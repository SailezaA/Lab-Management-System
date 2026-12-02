"""Website bookings submitted by hand waited for a Delivery Note that lab services never get,
and their Paid/Unpaid did not follow invoices or payments made in the ERP. Fix both for existing orders."""

import frappe

from pathology_lab.services.billing import sync_payment_status


def execute():
	bookings = frappe.get_all("Sales Order", filters={"pl_status": ["is", "set"], "docstatus": 1}, pluck="name")
	for name in bookings:
		doc = frappe.get_doc("Sales Order", name)
		if not doc.skip_delivery_note and all(not frappe.db.get_value("Item", r.item_code, "is_stock_item") for r in doc.items):
			doc.db_set("skip_delivery_note", 1, update_modified=False)
			doc.set_status(update=True)
	sync_payment_status(bookings)
