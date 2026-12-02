"""The lab does not offer home collection: bookings are lab visits only.

Fixture sync never deletes custom fields, so remove the home-collection ones here.
The fee Item is disabled rather than deleted, in case transactions reference it.
"""

import frappe

REMOVED_FIELDS = {
	"Website Settings": (
		"pl_home_collection_fee",
		"pl_free_collection_above",
		"pl_collection_fee_item",
		"pl_column_break_p",
	),
	"Sales Order": ("pl_mode", "pl_address_section", "pl_address", "pl_landmark", "pl_contact_phone"),
}
FEE_ITEM = "HOME-COLLECTION-FEE"


def execute():
	for dt, fieldnames in REMOVED_FIELDS.items():
		for fieldname in fieldnames:
			frappe.delete_doc("Custom Field", f"{dt}-{fieldname}", force=True, ignore_missing=True)
		frappe.clear_cache(doctype=dt)

	if frappe.db.exists("Item", FEE_ITEM):
		frappe.db.set_value("Item", FEE_ITEM, "disabled", 1)

	# Old payment label
	frappe.db.sql(
		"update `tabSales Order` set pl_payment_method = 'Pay at Lab' where pl_payment_method = 'Pay at Collection'"
	)
