"""ERP documents behind the front desk buttons.

- Confirm / Sample collected / Completed: the booking's Sales Order is submitted (Draft → To Bill).
- Paid: a Sales Invoice is made from the Sales Order and a Payment Entry records the payment,
  using the mode of payment the patient chose (Cash, QR / Wallet, Card). The invoice carries the
  booking's patient, so healthcare creates the Sample Collection, Observations and Diagnostic Report
  for it on submit (see pathology_lab.services.lab).
- Unpaid: that Payment Entry and Sales Invoice are cancelled again.
- Cancel: a submitted Sales Order is cancelled (only once nothing is billed against it).

Staff call this through pathology_lab.api.desk, which checks the Lab Staff role first; the Lab
Staff role itself has no submit rights on these doctypes, so documents are saved with ignore_permissions.
"""

from __future__ import annotations

import frappe
from frappe import _
from frappe.utils import flt, today

# Booking "mode of payment" → ERPNext Mode of Payment record.
MODE_OF_PAYMENT = {"Cash": "Cash", "QR / Wallet": "QR / Wallet", "Card": "Credit Card"}
QR_MODE = "QR / Wallet"


def ensure_payment_modes():
	"""ERPNext ships Cash and Credit Card; QR / Wallet (Fonepay, eSewa, Khalti) is added here."""
	if frappe.db.exists("DocType", "Mode of Payment") and not frappe.db.exists("Mode of Payment", QR_MODE):
		frappe.get_doc({"doctype": "Mode of Payment", "mode_of_payment": QR_MODE, "type": "Bank", "enabled": 1}).insert(
			ignore_permissions=True
		)


def _sudo(doc):
	doc.flags.ignore_permissions = True
	return doc


def invoices_for(sales_order: str) -> list[str]:
	"""Submitted Sales Invoices billed against a booking."""
	return frappe.get_all(
		"Sales Invoice Item",
		filters={"sales_order": sales_order, "docstatus": 1, "parenttype": "Sales Invoice"},
		pluck="parent",
		distinct=True,
	)


def submit_booking(so) -> bool:
	"""Draft → submitted. Lab tests are services, so no Delivery Note is expected."""
	if so.docstatus != 0:
		return False
	so.skip_delivery_note = 1
	_sudo(so).submit()
	return True


def cancel_booking(so) -> bool:
	if so.docstatus != 1:
		return False
	if invoices_for(so.name):
		frappe.throw(_("{0} is already paid. Mark it unpaid first, which cancels its invoice, then cancel the booking.").format(so.name))
	_sudo(so).cancel()
	return True


def _mode_account(mode: str, company: str) -> str | None:
	from erpnext.accounts.doctype.sales_invoice.sales_invoice import get_bank_cash_account

	try:
		return (get_bank_cash_account(mode, company) or {}).get("account")
	except frappe.ValidationError:
		# No account set on the Mode of Payment for this company: use the company's default cash/bank.
		frappe.clear_last_message()
		return None


def bill_booking(so, method: str | None) -> dict:
	"""Invoice the booking and record the payment. Safe to call twice: it reuses what exists."""
	from erpnext.accounts.doctype.payment_entry.payment_entry import get_payment_entry
	from erpnext.selling.doctype.sales_order.sales_order import make_sales_invoice

	submit_booking(so)

	existing = invoices_for(so.name)
	if existing:
		invoice = frappe.get_doc("Sales Invoice", existing[0])
	else:
		invoice = make_sales_invoice(so.name, ignore_permissions=True)
		invoice.due_date = today()
		set_invoice_patient(invoice)
		_sudo(invoice).insert()
		invoice.submit()

	payment = None
	if flt(invoice.outstanding_amount) > 0:
		mode = MODE_OF_PAYMENT.get(method or "", "Cash")
		account = _mode_account(mode, invoice.company)
		payment = get_payment_entry("Sales Invoice", invoice.name, bank_account=account, ignore_permissions=True)
		payment.mode_of_payment = mode
		payment.reference_no = so.name  # required when the money goes to a bank account
		payment.reference_date = today()
		payment.remarks = _("Paid at the lab ({0}) for booking {1}").format(method or mode, so.name)
		_sudo(payment).insert()
		payment.submit()

	return {"invoice": invoice.name, "payment": payment.name if payment else None}


def unbill_booking(so) -> list[str]:
	"""Undo bill_booking: cancel the payments, then the invoices. Returns what was cancelled."""
	cancelled = []
	for invoice in invoices_for(so.name):
		payments = frappe.get_all(
			"Payment Entry Reference",
			filters={"reference_doctype": "Sales Invoice", "reference_name": invoice, "docstatus": 1, "parenttype": "Payment Entry"},
			pluck="parent",
			distinct=True,
		)
		for name in payments:
			_sudo(frappe.get_doc("Payment Entry", name)).cancel()
			cancelled.append(name)
		_sudo(frappe.get_doc("Sales Invoice", invoice)).cancel()
		cancelled.append(invoice)
	return cancelled


# ---------------------------------------------------------------- sync from ERP documents
# Staff may also bill straight in the ERP (submit the order, make the invoice, record a payment).
# These hooks keep the website booking's Paid/Unpaid in step however the money was recorded.

MODE_FROM_ERP = {v: k for k, v in MODE_OF_PAYMENT.items()}


def _is_booking(name: str) -> bool:
	from pathology_lab.services.booking import is_booking

	return bool(name) and is_booking(name)


def sync_payment_status(sales_orders) -> None:
	for so in {s for s in sales_orders if s}:
		if not _is_booking(so):
			continue
		invoices = invoices_for(so)
		outstanding = sum(flt(o) for o in frappe.get_all("Sales Invoice", filters={"name": ["in", invoices]}, pluck="outstanding_amount")) if invoices else 0
		paid = bool(invoices) and outstanding <= 0
		values = {"pl_payment_status": "Paid" if paid else "Unpaid"}
		payment = None
		if paid:
			payment = frappe.db.get_value(
				"Payment Entry Reference",
				{"reference_doctype": "Sales Invoice", "reference_name": ["in", invoices], "docstatus": 1, "parenttype": "Payment Entry"},
				"parent",
				order_by="creation desc",
			)
			mode = MODE_FROM_ERP.get(frappe.db.get_value("Payment Entry", payment, "mode_of_payment") or "") if payment else None
			if mode:
				values["pl_payment_method"] = mode
		if paid:
			from pathology_lab.services.lab import advance_booking

			# Paying confirms a booking that was still waiting at Requested.
			advance_booking(so, "Confirmed", payment or "ERP")
		current = frappe.db.get_value("Sales Order", so, list(values), as_dict=True)
		changed = {k: v for k, v in values.items() if current.get(k) != v}
		if not changed:
			continue
		frappe.db.set_value("Sales Order", so, changed, update_modified=False)
		frappe.get_doc("Sales Order", so).add_comment(
			"Info",
			", ".join(f"{frappe.unscrub(k.removeprefix('pl_'))}: {v}" for k, v in changed.items())
			+ (f" (from {payment})" if payment else " (from ERP)"),
		)


def set_invoice_patient(doc, method=None):
	"""Sales Invoice before_validate: a booking's invoice is for its patient. Healthcare only creates the
	Sample Collection, Observations and Diagnostic Report for invoices that name a patient."""
	if doc.get("patient") or doc.docstatus != 0 or not frappe.get_meta("Sales Invoice").has_field("patient"):
		return
	for so in _orders_for_invoice(doc):
		if not _is_booking(so):
			continue
		patient = frappe.db.get_value("Sales Order", so, "pl_patient")
		if patient and frappe.db.exists("Patient", patient):
			doc.patient = patient
			return


def _orders_for_invoice(invoice) -> list[str]:
	return [row.sales_order for row in invoice.items if row.get("sales_order")]


def _orders_for_payment(payment) -> list[str]:
	orders = []
	for ref in payment.references:
		if ref.reference_doctype == "Sales Order":
			orders.append(ref.reference_name)
		elif ref.reference_doctype == "Sales Invoice":
			orders += frappe.get_all(
				"Sales Invoice Item", filters={"parent": ref.reference_name, "sales_order": ["is", "set"]}, pluck="sales_order", distinct=True
			)
	return orders


def _safe_sync(orders):
	try:
		sync_payment_status(orders)
	except Exception:
		# Never block an accounting submit because the website status could not be updated.
		frappe.log_error(title="Pathology Lab: could not sync booking payment status")


def on_invoice_change(doc, method=None):
	_safe_sync(_orders_for_invoice(doc))


def on_payment_change(doc, method=None):
	_safe_sync(_orders_for_payment(doc))
