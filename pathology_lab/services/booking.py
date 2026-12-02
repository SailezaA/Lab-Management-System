"""Website bookings, stored as ERPNext Sales Orders with pl_* custom fields.

- Sales Order Items are the Items healthcare keeps for each Observation Template (tests and packages).
- Patients visit the lab (there is no home collection); the visit date is the Sales Order's delivery_date.
"""

from __future__ import annotations

import datetime
import re
from zoneinfo import ZoneInfo

import frappe
from frappe import _
from frappe.utils import add_days, cint, flt, getdate, today

from pathology_lab.services.catalog import get_catalog, slots_for_date

MOBILE_RE = re.compile(r"^9[78]\d{8}$")
# How the patient plans to pay at the lab. Nothing is charged online; the website only records it.
PAYMENT_MODES = {"cash": "Cash", "qr": "QR / Wallet", "card": "Card"}
GENDERS = {"F": "Female", "M": "Male", "O": "Other"}
SOURCE = "Website"


def lab_today() -> datetime.date:
	"""Today in the lab's time zone (Website Settings), the same clock the website uses for visit days."""
	tz = frappe.db.get_single_value("Website Settings", "pl_time_zone") or "Asia/Kathmandu"
	try:
		return datetime.datetime.now(ZoneInfo(tz)).date()
	except Exception:
		return getdate(today())


def is_booking(doc_or_name) -> bool:
	"""A website (or front-desk) lab booking: a Sales Order with the booking's source or mobile filled in.
	Ordinary ERP Sales Orders have neither and are left alone."""
	if isinstance(doc_or_name, str):
		row = frappe.db.get_value("Sales Order", doc_or_name, ["pl_source", "pl_mobile"], as_dict=True)
	else:
		row = doc_or_name
	return bool(row and (row.get("pl_source") or row.get("pl_mobile")))


def normalize_mobile(value: str | None) -> str:
	digits = re.sub(r"\D", "", value or "")
	if digits.startswith("977") and len(digits) == 13:
		digits = digits[3:]
	return digits


def resolve_items(ids: list[str]) -> list[dict]:
	"""Turn website ids (test or package slugs) into Sales Order Item rows using current Frappe prices."""
	catalog = get_catalog()
	listed = {t["id"]: t for t in catalog["tests"]} | {p["id"]: p for p in catalog["packages"]}
	templates = {
		r.pl_slug: r
		for r in frappe.get_all(
			"Observation Template",
			filters={"pl_slug": ["in", list(listed)]},
			fields=["pl_slug", "name", "item"],
		)
	} if listed else {}

	rows, seen = [], set()
	for item_id in ids:
		if item_id in seen:
			continue
		seen.add(item_id)
		entry, tpl = listed.get(item_id), templates.get(item_id)
		if not entry or not tpl or not tpl.item:
			frappe.throw(_("“{0}” is no longer available. Please remove it from your cart.").format(item_id))
		is_package = "tests" in entry
		rows.append(
			{
				"item_code": tpl.item,
				"item_name": f"{entry['name']} package" if is_package else entry["name"],
				"qty": 1,
				"rate": entry["price"],
				"pl_observation_template": tpl.name,
				"pl_mrp": entry["mrp"],
				"pl_fasting_hours": entry["fast"],
			}
		)
	return rows


def validate_booking_input(data: dict, settings: dict) -> dict:
	"""Validate and normalise website input. Returns field values for a Sales Order."""
	ids = [str(x) for x in (data.get("items") or []) if x]
	if not ids:
		frappe.throw(_("Add at least one test to book."))

	patient_name = (data.get("patient_name") or "").strip()
	if len(patient_name) < 2:
		frappe.throw(_("Enter the patient's full name."))

	mobile = normalize_mobile(data.get("mobile"))
	if not MOBILE_RE.match(mobile):
		frappe.throw(_("Enter a valid 10-digit mobile number, e.g. 98XXXXXXXX."))

	age = data.get("age")
	if age not in (None, ""):
		try:
			age = int(age)
		except (TypeError, ValueError):
			frappe.throw(_("Age must be a number."))
		if not 0 <= age <= 120:
			frappe.throw(_("Enter a valid age."))
	else:
		age = None

	visit_date = getdate(data.get("collection_date"))
	now = lab_today()
	first, last = getdate(add_days(now, 1)), getdate(add_days(now, settings["bookingDaysAhead"]))
	if not first <= visit_date <= last:
		frappe.throw(_("Pick a visit day between {0} and {1}.").format(first, last))

	slot = data.get("slot")
	if slot not in slots_for_date(visit_date):
		frappe.throw(_("Pick one of the available time slots for that day."))

	payment = PAYMENT_MODES.get(data.get("payment") or "cash")
	if not payment:
		frappe.throw(_("Choose how you will pay at the lab: cash, QR or card."))

	return {
		"pl_patient_name": patient_name,
		"pl_age": age,
		"pl_gender": GENDERS.get(data.get("gender") or "", None),
		"pl_mobile": mobile,
		"pl_email": (data.get("email") or "").strip() or None,
		"delivery_date": visit_date,
		"pl_slot": slot,
		"pl_payment_method": payment,
		"items": resolve_items(ids),
	}


def get_or_create_customer(name: str, mobile: str) -> str:
	"""One Customer per mobile number; website bookings reuse it."""
	existing = frappe.db.get_value("Customer", {"mobile_no": mobile, "disabled": 0})
	if existing:
		return existing
	customer = frappe.get_doc(
		{
			"doctype": "Customer",
			"customer_name": name,
			"customer_type": "Individual",
			"mobile_no": mobile,
		}
	)
	customer.insert(ignore_permissions=True)
	return customer.name


def get_or_create_patient(
	name: str, mobile: str, customer: str, gender: str | None = None, email: str | None = None
) -> str:
	"""Healthcare Patient for a website booking.

	One mobile can book for several family members, so a Patient is matched on mobile *and* name.
	All patients booked from one mobile share that mobile's Customer, so no duplicate Customer is made.
	"""
	for p in frappe.get_all("Patient", filters={"mobile": mobile}, fields=["name", "patient_name"]):
		if (p.patient_name or "").strip().lower() == name.strip().lower():
			return p.name

	first, _sep, last = name.strip().partition(" ")
	sex = gender if gender and frappe.db.exists("Gender", gender) else None
	sex = sex or ("Prefer not to say" if frappe.db.exists("Gender", "Prefer not to say") else "Other")
	patient = frappe.get_doc(
		{
			"doctype": "Patient",
			"first_name": first,
			"last_name": last.strip() or None,
			"sex": sex,
			"mobile": mobile,
			"email": email,
			"customer": customer,
			"invite_user": 0,
		}
	)
	# Healthcare names a Patient after the person when set to "Patient Name". A name that is also a
	# DocType name (e.g. someone typing "Patient") is rejected by Frappe, so give it a numbered name.
	set_name = None
	full_name = " ".join(name.split())
	if frappe.db.get_single_value("Healthcare Settings", "patient_name_by") == "Patient Name" and frappe.db.exists("DocType", full_name):
		n = 1
		while frappe.db.exists("Patient", f"{full_name} - {n}"):
			n += 1
		set_name = f"{full_name} - {n}"
	# Website role has no Patient permission; input was validated by validate_booking_input.
	patient.insert(ignore_permissions=True, set_name=set_name)
	return patient.name


def apply_totals(doc):
	"""Set lab totals on a booking Sales Order. ERPNext computes the money totals afterwards."""
	doc.pl_mrp_total = sum(flt(r.pl_mrp or r.rate) * flt(r.qty or 1) for r in doc.items)
	doc.pl_max_fasting_hours = max((cint(r.pl_fasting_hours) for r in doc.items), default=0)


def validate_sales_order(doc, method=None):
	"""doc_events before_validate hook (before ERPNext computes totals); lab bookings only."""
	if not is_booking(doc):
		return
	doc.pl_mobile = normalize_mobile(doc.pl_mobile)
	if not MOBILE_RE.match(doc.pl_mobile or ""):
		frappe.throw(_("Mobile number must be 10 digits, e.g. 98XXXXXXXX."))
	if not doc.items:
		frappe.throw(_("A booking needs at least one test or package."))
	for row in doc.items:
		row.delivery_date = row.delivery_date or doc.delivery_date
	# Lab tests are services: no Delivery Note follows, so the order should go straight to billing.
	if doc.docstatus == 0 and all(not frappe.db.get_value("Item", row.item_code, "is_stock_item") for row in doc.items):
		doc.skip_delivery_note = 1
	apply_totals(doc)
