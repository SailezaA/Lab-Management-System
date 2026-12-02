"""Public booking RPC."""

import json

import frappe
from frappe import _
from frappe.rate_limiter import rate_limit
from frappe.utils import flt, today

from pathology_lab.services.booking import SOURCE, get_or_create_customer, get_or_create_patient, validate_booking_input
from pathology_lab.services.catalog import get_catalog


@frappe.whitelist(methods=["POST"])
# All website traffic arrives from the SSR server's IP, so limit per mobile number instead.
@rate_limit(key="mobile", limit=10, seconds=60 * 60, ip_based=False)
def create_booking(
	mobile: str,
	items: str | list,
	collection_date: str,
	slot: str,
	patient_name: str,
	age: int | str | None = None,
	gender: str | None = None,
	email: str | None = None,
	payment: str | None = "cash",
) -> dict:
	if isinstance(items, str):
		items = json.loads(items)
	settings = get_catalog()["settings"]
	values = validate_booking_input(
		{
			"mobile": mobile,
			"items": items,
			"collection_date": collection_date,
			"slot": slot,
			"patient_name": patient_name,
			"age": age,
			"gender": gender,
			"email": email,
			"payment": payment,
		},
		settings,
	)
	company = frappe.db.get_single_value("Website Settings", "pl_company") or frappe.defaults.get_global_default("company")
	if not company:
		frappe.throw(_("Website bookings are not set up yet. Please call the lab."))

	items = values.pop("items")
	customer = get_or_create_customer(values["pl_patient_name"], values["pl_mobile"])
	values["pl_patient"] = get_or_create_patient(
		values["pl_patient_name"], values["pl_mobile"], customer, values.get("pl_gender"), values.get("pl_email")
	)
	doc = frappe.get_doc(
		{
			"doctype": "Sales Order",
			"company": company,
			"customer": customer,
			"transaction_date": today(),
			"order_type": "Sales",
			"ignore_pricing_rule": 1,
			"pl_source": SOURCE,
			"pl_status": "Requested",
			"pl_payment_status": "Unpaid",
			**values,
			"items": [{**row, "delivery_date": values["delivery_date"]} for row in items],
		}
	)
	# Input is fully validated above; the website role has no Sales Order / Customer permissions.
	# Set before set_missing_values: ERPNext checks Customer read permission there unless this flag is on.
	doc.flags.ignore_permissions = True
	# Fill UOM, income account etc. from the Items, then put back our server-side prices.
	doc.run_method("set_missing_values")
	for row, src in zip(doc.items, items):
		row.qty, row.rate, row.price_list_rate = 1, src["rate"], src["rate"]
		row.discount_percentage = row.discount_amount = 0
	doc.insert(ignore_permissions=True)

	return {
		"bookingId": doc.name,
		"collectionDate": str(doc.delivery_date),
		"slot": doc.pl_slot,
		"itemCount": len(doc.items),
		"mrpTotal": flt(doc.pl_mrp_total),
		"subtotal": flt(doc.net_total),
		"total": flt(doc.grand_total),
		"maxFastingHours": doc.pl_max_fasting_hours,
	}
