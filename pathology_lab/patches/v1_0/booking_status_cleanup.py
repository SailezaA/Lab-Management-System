"""Booking status had a default, so every ordinary ERP Sales Order looked like a lab booking on the front desk.
Clear it on orders that are not bookings, then bring existing bookings in step with their Lab Tests."""

import frappe

from pathology_lab.services.lab import sync_booking_status


def execute():
	plain = frappe.get_all(
		"Sales Order",
		filters={"pl_source": ["is", "not set"], "pl_mobile": ["is", "not set"]},
		or_filters={"pl_status": ["is", "set"], "pl_payment_status": ["is", "set"]},
		pluck="name",
	)
	for name in plain:
		frappe.db.set_value("Sales Order", name, {"pl_status": None, "pl_payment_status": None}, update_modified=False)

	for name in frappe.get_all("Lab Test", filters={"pl_booking": ["is", "set"], "docstatus": ["!=", 2]}, pluck="pl_booking", distinct=True):
		sync_booking_status(name, "Lab Test")

	# Paid at the desk or in the ERP while still "Requested": paying confirms the booking.
	for name in frappe.get_all("Sales Order", filters={"pl_status": "Requested", "pl_payment_status": "Paid", "docstatus": 1}, pluck="name"):
		from pathology_lab.services.lab import advance_booking

		advance_booking(name, "Confirmed", "payment")
