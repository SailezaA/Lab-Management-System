"""Staff price manager RPC. Called with the staff member's own Frappe session."""

import json

import frappe
from frappe import _
from frappe.utils import cint, flt

from pathology_lab.services.catalog import TEMPLATE, category_labels, clear_cache
from pathology_lab.services.staff import require_staff


def _require_staff():
	require_staff(_("Only lab staff can manage prices."))


@frappe.whitelist(methods=["GET"])
def list_pricing(filter: str | None = None) -> list[dict]:
	_require_staff()
	or_filters = None
	if filter:
		like = f"%{filter.strip()}%"
		or_filters = {"observation": ["like", like], "abbr": ["like", like], "pl_slug": ["like", like]}
	# Billable templates only: result rows inside a test (components) have no price of their own.
	rows = frappe.get_list(
		TEMPLATE,
		filters={"is_billable": 1},
		or_filters=or_filters,
		fields=["name", "pl_slug", "abbr", "observation", "medical_department", "pl_is_package", "pl_mrp", "rate", "pl_web_listed", "pl_disabled"],
		order_by="observation asc",
		limit_page_length=500,
	)
	# Packages are Observation Templates too, so they are priced here as well.
	labels = category_labels()
	return [
		{
			"name": r.name,
			"slug": r.pl_slug or "",
			"code": r.abbr or "",
			"testName": r.observation,
			"cat": "Package" if r.pl_is_package else labels.get(r.medical_department, r.medical_department or ""),
			"mrp": flt(r.pl_mrp),
			"price": flt(r.rate),
			"listed": bool(r.pl_web_listed) and not r.pl_disabled,
		}
		for r in rows
	]


def set_item_price(item: str, rate: float):
	"""The template's Item's selling price, which invoices use. Updated here rather than by healthcare,
	whose Observation Template sync renames the Item from an unrelated field."""
	from healthcare.healthcare.doctype.clinical_procedure_template.clinical_procedure_template import make_item_price

	price_list = frappe.db.get_single_value("Selling Settings", "selling_price_list") or frappe.db.get_value("Price List", {"selling": 1})
	existing = frappe.get_all(
		"Item Price", filters={"item_code": item, "price_list": price_list}, pluck="name", order_by="valid_from desc, creation desc"
	)
	if not existing:
		make_item_price(item, rate)
		return
	for name in existing:
		price = frappe.get_doc("Item Price", name)
		price.price_list_rate = rate
		price.save()


@frappe.whitelist(methods=["POST"])
def update_pricing(changes: str | list) -> dict:
	"""changes: [{name, mrp?, price?, listed?}]. All rows are validated before any is saved."""
	_require_staff()
	if isinstance(changes, str):
		changes = json.loads(changes)
	if not isinstance(changes, list) or not changes:
		frappe.throw(_("Nothing to save."))

	todo = []
	for ch in changes:
		doc = frappe.get_doc(TEMPLATE, ch.get("name"))
		doc.check_permission("write")
		rate = flt(ch["price"]) if "price" in ch else flt(doc.rate)
		if "mrp" in ch:
			doc.pl_mrp = flt(ch["mrp"])
		if "listed" in ch:
			doc.pl_web_listed = cint(bool(ch["listed"]))
			if doc.pl_web_listed:
				doc.pl_disabled = 0
		if rate <= 0:
			frappe.throw(_("{0}: offer price must be more than zero.").format(doc.observation))
		if flt(doc.pl_mrp) and rate > flt(doc.pl_mrp):
			frappe.throw(_("{0}: offer price can't be higher than MRP.").format(doc.observation))
		if doc.pl_web_listed and not doc.pl_slug:
			frappe.throw(_("{0}: set a URL slug before listing it on the website.").format(doc.observation))
		if rate != flt(doc.rate) and not doc.item:
			frappe.throw(_("{0} has no Item, so it can't be priced. Set its Item in the ERP.").format(doc.observation))
		todo.append((doc, rate))

	for doc, rate in todo:
		doc.save()
		if rate != flt(doc.rate):
			doc.db_set("rate", rate)
			set_item_price(doc.item, rate)
	clear_cache()
	return {"saved": len(todo)}
