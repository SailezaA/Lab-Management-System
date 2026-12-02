"""Staff front desk: the day's lab visits and their status. Called with the staff member's own Frappe session.

A booking is a Sales Order with pl_* fields (see pathology_lab.services.booking); no extra DocTypes.
"""

from __future__ import annotations

import re

import frappe
from frappe import _
from frappe.utils import cint, flt, get_url, getdate

from pathology_lab.services import billing
from pathology_lab.services import lab
from pathology_lab.services.booking import PAYMENT_MODES, is_booking, lab_today
from pathology_lab.services.staff import require_staff

STATUSES = ("Requested", "Confirmed", "Collected", "Completed", "Cancelled")
FLOW = ("Requested", "Confirmed", "Collected", "Completed")  # forward only; skipping ahead is allowed
PAYMENT_STATUSES = ("Unpaid", "Paid")
GENDER_SHORT = {"Female": "F", "Male": "M", "Other": "O"}
_SLOT_START = re.compile(r"(\d{1,2}):(\d{2})")
_MERIDIEM = re.compile(r"\b(AM|PM)\b")


def _require_staff():
	require_staff(_("Only lab staff can see lab visits."))


def slot_sort_key(label: str | None) -> int:
	"""Minutes after midnight for a slot label like "6:30 – 8:00 AM" or "11:30 AM – 1:00 PM"."""
	m = _SLOT_START.search(label or "")
	if not m:
		return 24 * 60
	hour, minute = int(m.group(1)) % 12, int(m.group(2))
	# The first AM/PM in the label belongs to the start time (it is only omitted when both ends share it).
	mer = _MERIDIEM.search(label or "")
	if mer and mer.group(1) == "PM":
		hour += 12
	return hour * 60 + minute


def _rows(filters: dict, or_filters: dict | None = None) -> list[dict]:
	return frappe.get_list(
		"Sales Order",
		filters=filters,
		or_filters=or_filters,
		fields=[
			"name", "delivery_date", "pl_slot", "pl_status", "pl_payment_status", "pl_payment_method",
			"pl_patient_name", "pl_age", "pl_gender", "pl_mobile", "pl_max_fasting_hours", "grand_total",
			"docstatus", "status",
		],
		order_by="delivery_date asc, creation asc",
		limit_page_length=300,
	)


@frappe.whitelist(methods=["GET"])
def list_bookings(date: str | None = None, status: str | None = None, q: str | None = None) -> dict:
	"""Visits for one day, or (with q) matching bookings on any day.

	counts and unpaidTotal ignore the status filter so the page can show every tab's count.
	"""
	_require_staff()
	day = getdate(date) if date else lab_today()
	q = (q or "").strip()
	# Lab bookings only: ordinary ERP Sales Orders have no booking mobile.
	base = {"pl_status": ["is", "set"], "pl_mobile": ["is", "set"], "docstatus": ["!=", 2]}
	if q:
		like = f"%{q}%"
		rows = _rows(base, {"name": ["like", like], "pl_mobile": ["like", like], "pl_patient_name": ["like", like]})
	else:
		rows = _rows({**base, "delivery_date": day})

	counts = {s: 0 for s in STATUSES}
	unpaid = 0.0
	for r in rows:
		counts[r.pl_status] = counts.get(r.pl_status, 0) + 1
		if r.pl_status != "Cancelled" and r.pl_payment_status != "Paid":
			unpaid += flt(r.grand_total)
	if status and status in STATUSES:
		rows = [r for r in rows if r.pl_status == status]
	rows.sort(key=lambda r: (r.delivery_date, slot_sort_key(r.pl_slot)))

	names = [r.name for r in rows]
	items: dict[str, list[str]] = {n: [] for n in names}
	reports: dict[str, list[int]] = {n: [0, 0] for n in names}  # [ready, total]
	invoices: dict[str, str] = {}
	lab_docs: dict[str, tuple] = {}
	if names:
		for inv in frappe.get_all(
			"Sales Invoice Item",
			filters={"sales_order": ["in", names], "docstatus": 1, "parenttype": "Sales Invoice"},
			fields=["sales_order", "parent"],
		):
			invoices.setdefault(inv.sales_order, inv.parent)
		invoice_status = dict(
			frappe.get_all("Sales Invoice", filters={"name": ["in", list(set(invoices.values()))]}, fields=["name", "status"], as_list=True)
		) if invoices else {}
		for it in frappe.get_all(
			"Sales Order Item",
			filters={"parent": ["in", names], "parenttype": "Sales Order"},
			fields=["parent", "item_name"],
			order_by="idx asc",
		):
			items[it.parent].append(it.item_name)
		for name in names:
			reports[name] = list(lab.reports_summary(name))
		lab_docs = {name: (lab.sample_collection_for(name), lab.diagnostic_report_for(name)) for name in names}

	return {
		"date": str(day),
		"today": str(lab_today()),
		"counts": counts,
		"unpaidTotal": unpaid,
		"bookings": [
			{
				"name": r.name,
				"date": str(r.delivery_date),
				"slot": r.pl_slot or "",
				"status": r.pl_status,
				"paymentStatus": r.pl_payment_status or "Unpaid",
				"paymentMethod": r.pl_payment_method or "",
				"patientName": r.pl_patient_name or "",
				"age": r.pl_age,
				"gender": GENDER_SHORT.get(r.pl_gender or "", ""),
				"mobile": r.pl_mobile or "",
				"maxFastingHours": cint(r.pl_max_fasting_hours),
				"total": flt(r.grand_total),
				"items": items[r.name],
				# Booked tests and packages, and how many have every result approved.
				"reportsTotal": max(reports[r.name][1], len(items[r.name])),
				"reportsReady": reports[r.name][0],
				"sampleCollection": (lab_docs[r.name][0] or {}).get("name", ""),
				"sampleCollectionStatus": (lab_docs[r.name][0] or {}).get("status", ""),
				"sampleCollectionUrl": get_url(f"/app/sample-collection/{lab_docs[r.name][0].name}") if lab_docs[r.name][0] else "",
				"diagnosticReport": (lab_docs[r.name][1] or {}).get("name", ""),
				"diagnosticReportStatus": (lab_docs[r.name][1] or {}).get("status", ""),
				"deskUrl": get_url(f"/app/sales-order/{r.name}"),
				# ERP side: Draft until confirmed, then the Sales Order's own status (To Bill, Completed…).
				"erpStatus": "Draft" if r.docstatus == 0 else r.status,
				"invoice": invoices.get(r.name) or "",
				"invoiceStatus": invoice_status.get(invoices.get(r.name), "") if r.name in invoices else "",
				"invoiceUrl": get_url(f"/app/sales-invoice/{invoices[r.name]}") if r.name in invoices else "",
			}
			for r in rows
		],
	}


def check_transition(current: str, new: str):
	if new not in STATUSES:
		frappe.throw(_("Unknown status {0}.").format(new))
	if new == current:
		return
	if current == "Completed":
		frappe.throw(_("This visit is already completed."))
	if current == "Cancelled":
		frappe.throw(_("This booking was cancelled. Make a new booking instead."))
	if new != "Cancelled" and FLOW.index(new) < FLOW.index(current):
		frappe.throw(_("A booking can't go back from {0} to {1}.").format(_(current), _(new)))


@frappe.whitelist(methods=["POST"])
def update_booking(name: str, status: str | None = None, payment_status: str | None = None, payment_method: str | None = None) -> dict:
	"""Move a visit along (Requested → Confirmed → Collected → Completed, or Cancelled), mark it paid, and/or
	record how the patient paid (Cash, QR / Wallet, Card)."""
	_require_staff()
	doc = frappe.get_doc("Sales Order", name)
	doc.check_permission("write")
	if not is_booking(doc) or not doc.get("pl_status"):
		frappe.throw(_("{0} is not a lab booking.").format(name))
	if doc.docstatus == 2:
		frappe.throw(_("{0} is cancelled in the ERP.").format(name))

	changes = {}
	notes = []
	if status and status != doc.pl_status:
		check_transition(doc.pl_status, status)
		# The Sample Collection is made from the paid invoice, so the sample can only be taken once paid.
		paid = (payment_status or doc.pl_payment_status) == "Paid"
		if status in ("Collected", "Completed") and not paid:
			frappe.throw(_("{0} isn't paid yet. Mark it paid first: paying creates its Sample Collection.").format(name))
		changes["pl_status"] = status
		if status == "Cancelled":
			if billing.cancel_booking(doc):
				notes.append(_("Sales Order cancelled"))
		elif billing.submit_booking(doc):
			notes.append(_("Sales Order submitted"))
	if payment_status and payment_status != doc.pl_payment_status:
		if payment_status not in PAYMENT_STATUSES:
			frappe.throw(_("Unknown payment status {0}.").format(payment_status))
		changes["pl_payment_status"] = payment_status
	if payment_method and payment_method != doc.pl_payment_method:
		if payment_method not in PAYMENT_MODES.values():
			frappe.throw(_("Unknown mode of payment {0}.").format(payment_method))
		if doc.pl_payment_status == "Paid" and payment_status != "Unpaid":
			frappe.throw(_("{0} is already paid by {1}. Mark it unpaid first to change how it was paid.").format(name, doc.pl_payment_method))
		changes["pl_payment_method"] = payment_method

	# Paying creates the invoice and payment; un-paying cancels them again.
	billed = None
	if changes.get("pl_payment_status") == "Paid":
		# Payment submits the order, so a booking still waiting for confirmation is confirmed with it.
		if changes.get("pl_status", doc.pl_status) == "Requested":
			changes["pl_status"] = "Confirmed"
		billed = billing.bill_booking(doc, changes.get("pl_payment_method") or doc.pl_payment_method)
		notes.append(_("Invoice {0}").format(billed["invoice"]) + (_(", payment {0}").format(billed["payment"]) if billed["payment"] else ""))
	elif changes.get("pl_payment_status") == "Unpaid":
		undone = billing.unbill_booking(doc)
		if undone:
			notes.append(_("Cancelled {0}").format(", ".join(undone)))
	if changes:
		# db_set works for draft and submitted Sales Orders alike, and these fields don't affect totals.
		doc.db_set(changes, notify=True)
		doc.add_comment(
			"Info",
			", ".join(f"{frappe.unscrub(k.removeprefix('pl_'))}: {v}" for k, v in changes.items())
			+ (f". {'; '.join(notes)}" if notes else "")
			+ " (front desk)",
		)
	doc.reload()
	collection = lab.sample_collection_for(doc.name)
	note = ""
	if doc.pl_payment_status == "Paid" and not collection:
		note = (
			_("No patient on {0}, so healthcare made no Sample Collection. Create it in the ERP.").format(doc.name)
			if not doc.get("pl_patient")
			else _("No Sample Collection was made for {0}. Check that its tests are Observation Templates.").format(doc.name)
		)
	invoices = billing.invoices_for(doc.name)
	return {
		"name": doc.name,
		"status": doc.pl_status,
		"paymentStatus": doc.pl_payment_status,
		"paymentMethod": doc.pl_payment_method or "",
		"erpStatus": "Draft" if doc.docstatus == 0 else doc.status,
		"invoice": invoices[0] if invoices else "",
		"sampleCollection": collection.name if collection else "",
		"sampleCollectionUrl": get_url(f"/app/sample-collection/{collection.name}") if collection else "",
		"note": note,
	}
