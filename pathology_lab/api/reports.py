"""Patient report lookup: a booking ID (Sales Order name) plus the mobile number it was booked with."""

import frappe
from frappe import _
from frappe.rate_limiter import rate_limit
from frappe.utils import format_date, format_datetime

from pathology_lab.services import lab
from pathology_lab.services.booking import normalize_mobile

GENDER_SHORT = {"Female": "F", "Male": "M", "Other": "O"}


def _verified_booking(mobile: str, booking_id: str):
	"""A website booking is a Sales Order; its ID is the Sales Order name."""
	booking_id = (booking_id or "").strip().upper()
	row = frappe.db.get_value(
		"Sales Order",
		booking_id,
		["name", "pl_mobile", "pl_patient_name", "pl_age", "pl_gender", "delivery_date", "pl_status", "docstatus"],
		as_dict=True,
	)
	# Same message for "no such booking" and "wrong number", so IDs can't be probed.
	if (
		not row
		or not row.pl_mobile
		or normalize_mobile(row.pl_mobile) != normalize_mobile(mobile)
		or row.pl_status == "Cancelled"
		or row.docstatus == 2
	):
		frappe.throw(_("We couldn't find a booking with that phone number and booking ID."), frappe.AuthenticationError)
	return row


@frappe.whitelist(methods=["POST"])
@rate_limit(key="booking_id", limit=20, seconds=60 * 60, ip_based=False)
def lookup(mobile: str, booking_id: str) -> dict:
	"""One line per booked test or package.

	A result reaches the patient only through the booking's Diagnostic Report, and only once healthcare
	has marked that report Approved (every result approved). Until then approved tests show as Processing.
	Bookings made before Observation Templates download their Lab Tests instead.
	"""
	b = _verified_booking(mobile, booking_id)
	report = lab.diagnostic_report_for(b.name)
	report_ready = bool(report and report.status == "Approved")

	reports = []
	for row in lab.progress(b.name):
		if row["lab_test"]:
			ready, state, report_id = row["state"] == "ready", row["state"], row["lab_test"]
		else:
			ready = report_ready and row["state"] == "ready"
			state = "ready" if ready else ("awaiting" if row["state"] == "awaiting" else "processing")
			report_id = report.name if ready else None
		if ready:
			date = _("Released {0}").format(format_datetime(row["released"] or (report and report.modified), "d MMM yyyy, h:mm a"))
		elif state == "awaiting":
			date = _("Awaiting sample")
		elif row.get("expected"):
			date = _("Expected {0}").format(format_date(row["expected"], "d MMM yyyy"))
		else:
			date = _("Processing")
		reports.append({"id": report_id, "name": row["name"], "ready": ready, "state": state, "date": date})

	return {
		"patient": " · ".join(
			x for x in [b.pl_patient_name, f"{b.pl_age or ''} {GENDER_SHORT.get(b.pl_gender, '')}".strip()] if x
		),
		"bookingId": b.name,
		"collectedOn": format_date(b.delivery_date, "d MMM yyyy"),
		"reportReady": report_ready,
		"reports": reports,
	}


@frappe.whitelist(methods=["GET"])
@rate_limit(key="booking_id", limit=60, seconds=60 * 60, ip_based=False)
def download(mobile: str, booking_id: str, report: str | None = None, lab_test: str | None = None):
	"""PDF of the booking's approved Diagnostic Report (or, for older bookings, a submitted Lab Test)."""
	b = _verified_booking(mobile, booking_id)
	name = report or lab_test
	doctype, title = _released(b.name, name)

	# Access was checked above (booking ID + mobile, report released). The website user has no permission
	# on these doctypes, and healthcare's Diagnostic Report print format reads the Observations with
	# permission-checked queries, so this one document is rendered as Administrator.
	user = frappe.session.user
	frappe.flags.ignore_print_permissions = True
	try:
		frappe.set_user("Administrator")
		pdf = frappe.get_print(doctype, name, print_format=_report_format(doctype), as_pdf=True)
	finally:
		frappe.set_user(user)
		frappe.flags.ignore_print_permissions = False

	frappe.local.response.filename = f"{b.name}-{frappe.scrub(title)}.pdf"
	frappe.local.response.filecontent = pdf
	frappe.local.response.type = "pdf"


def _released(booking: str, name: str | None) -> tuple[str, str]:
	"""(doctype, title) of a report the booking may download, or PermissionError."""
	if name and frappe.db.exists("Diagnostic Report", name):
		dr = frappe.db.get_value("Diagnostic Report", name, ["pl_booking", "status", "docstatus"], as_dict=True)
		if dr.pl_booking == booking and dr.status == "Approved" and dr.docstatus != 2:
			return "Diagnostic Report", "report"
	elif name and frappe.db.exists("Lab Test", name) and frappe.get_meta("Lab Test").has_field("pl_booking"):
		lt = frappe.db.get_value("Lab Test", name, ["pl_booking", "docstatus", "lab_test_name"], as_dict=True)
		if lt.pl_booking == booking and lt.docstatus == 1:
			return "Lab Test", lt.lab_test_name or name
	frappe.throw(_("This report is not available yet."), frappe.PermissionError)


# Pathology Lab's "Lab Report" (website theme), then healthcare's own layouts. Frappe's plain "Standard"
# layout leaves the results out, so it is only the last resort.
FALLBACK_FORMATS = {"Diagnostic Report": ("Lab Report", "Diagnostic Report"), "Lab Test": ("Lab Test Print",)}


def _report_format(doctype: str) -> str | None:
	"""The doctype's default print format if the lab set one in the ERP, else the fallbacks above."""
	for name in (frappe.get_meta(doctype).default_print_format, *FALLBACK_FORMATS.get(doctype, ())):
		if name and frappe.db.exists("Print Format", {"name": name, "disabled": 0}):
			return name
	return None
