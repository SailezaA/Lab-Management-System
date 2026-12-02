"""Move the website catalogue from Lab Test Templates to Observation Templates.

Healthcare turns an Observation Template invoiced to a patient into a Sample Collection, Observations
and a Diagnostic Report. Each website Lab Test Template becomes an Observation Template that keeps the
same Item (so prices and past orders stay valid) and the same website fields:

- a test with result rows becomes a template with components, one leaf template per row;
- any other test becomes a single leaf template;
- a Grouped template (website package) becomes a template whose components are its tests.

Reference ranges are copied as text: review them in the ERP. Lab Test Templates are kept, unlisted.
Safe to run again: templates that already exist are left alone.
"""

import frappe
from frappe.utils import get_abbr

from pathology_lab.setup.install import ensure_healthcare_settings, ensure_item_group

GROUPED = "Grouped"
WEB_FIELDS = (
	"pl_web_listed", "pl_slug", "pl_aka", "pl_mrp", "pl_fasting_hours", "pl_report_time",
	"pl_parameters", "pl_sort_order", "pl_web_about", "pl_for_who",
)


def execute():
	if not frappe.db.exists("DocType", "Observation Template") or not frappe.db.exists("DocType", "Lab Test Template"):
		return
	# Fixtures are synced after patches; the website fields must exist before they are copied.
	from frappe.utils.fixtures import sync_fixtures

	sync_fixtures("pathology_lab")
	frappe.clear_cache(doctype="Observation Template")

	used = set(
		frappe.get_all("Sales Order Item", filters={"pl_lab_test_template": ["is", "set"]}, pluck="pl_lab_test_template", distinct=True)
	)
	names = [
		r.name
		for r in frappe.get_all("Lab Test Template", fields=["name", "pl_slug"])
		if r.pl_slug or r.name in used
	]
	tests = [n for n in names if frappe.db.get_value("Lab Test Template", n, "lab_test_template_type") != GROUPED]
	packages = [n for n in names if n not in tests]

	converted: dict[str, str] = {}
	for name in tests + packages:  # packages last: their tests must exist first
		converted[name] = convert(frappe.get_doc("Lab Test Template", name), converted)

	for lab_template, obs_template in converted.items():
		if obs_template:
			frappe.db.sql(
				"""update `tabSales Order Item` set pl_observation_template=%s
				where pl_lab_test_template=%s and ifnull(pl_observation_template, '')=''""",
				(obs_template, lab_template),
			)
			frappe.db.set_value("Lab Test Template", lab_template, "pl_web_listed", 0, update_modified=False)

	ensure_healthcare_settings()


def _unique_abbr(abbr: str | None, name: str) -> str:
	abbr = (abbr or get_abbr(name) or name[:10]).strip()
	base, n = abbr, 1
	while frappe.db.get_value("Observation Template", {"abbr": abbr, "observation": ["!=", name]}):
		n += 1
		abbr = f"{base}-{n}"
	return abbr


def _range(text: str | None) -> list[dict]:
	text = (text or "").strip()
	return [{"applies_to": "All", "age": "All", "permitted_data_type": "Quantity", "reference_text": text}] if text else []


def _leaf(name: str, abbr: str | None, uom: str | None, normal_range: str | None, sample: str | None, department: str | None) -> str:
	"""A result row of a compound test: one non-billable template, shared by every test that has it."""
	if frappe.db.exists("Observation Template", name):
		return name
	doc = frappe.get_doc(
		{
			"doctype": "Observation Template",
			"observation": name,
			"observation_category": "Laboratory",
			"abbr": _unique_abbr(abbr, name),
			"medical_department": department,
			"permitted_data_type": "Quantity",
			"permitted_unit": uom,
			"sample_collection_required": 1,
			"sample": sample,
			"is_billable": 0,
			"observation_reference_range": _range(normal_range),
		}
	)
	doc.flags.ignore_mandatory = True  # units are often blank on the old rows; staff fill them in later
	doc.insert(ignore_permissions=True)
	return doc.name


def convert(lt, converted: dict[str, str]) -> str | None:
	name = lt.lab_test_name or lt.name
	if frappe.db.exists("Observation Template", name):
		return name

	is_package = lt.lab_test_template_type == GROUPED
	rows = [r for r in lt.get("normal_test_templates") or [] if (r.lab_test_event or "").strip()]
	sample = lt.sample or frappe.db.get_value("Lab Test Sample", {}, "name")
	doc = frappe.new_doc("Observation Template")
	doc.update(
		{
			"observation": name,
			"observation_category": "Laboratory",
			"medical_department": lt.department,
			"description": lt.lab_test_description,
			"is_billable": 1,
			"link_existing_item": 1 if lt.item else 0,
			"item": lt.item,
			"item_code": lt.item or lt.lab_test_code,
			"item_group": lt.lab_test_group or ensure_item_group(),
			"rate": lt.lab_test_rate,
			"pl_is_package": 1 if is_package else 0,
			"pl_disabled": lt.disabled,
		}
	)
	for field in WEB_FIELDS:
		doc.set(field, lt.get(field))
	for c in lt.get("pl_conditions") or []:
		doc.append("pl_conditions", {"diagnosis": c.diagnosis})

	if is_package:
		components = [
			converted.get(g.lab_test_template)
			for g in lt.get("lab_test_groups") or []
			if g.template_or_new_line == "Add Test" and g.lab_test_template
		]
		components = list(dict.fromkeys(c for c in components if c))
		if not components:
			return None
		doc.has_component = 1
		for c in components:
			doc.append("observation_component", {"observation_template": c})
	elif len(rows) > 1:
		doc.has_component = 1
		for r in rows:
			leaf = _leaf(r.lab_test_event.strip(), None, r.lab_test_uom, r.normal_range, sample, lt.department)
			doc.append("observation_component", {"observation_template": leaf})
	else:
		row = rows[0] if rows else None
		doc.update(
			{
				"abbr": _unique_abbr(lt.lab_test_code, name),
				"permitted_data_type": "Quantity",
				"permitted_unit": (row.lab_test_uom if row else None) or lt.lab_test_uom,
				"sample_collection_required": 1,
				"sample": sample,
				"sample_qty": lt.sample_qty,
				"sample_details": lt.sample_details,
				"observation_reference_range": _range((row.normal_range if row else None) or lt.lab_test_normal_range),
			}
		)
	doc.flags.ignore_mandatory = True  # units are often blank on the old templates; staff fill them in later
	doc.insert(ignore_permissions=True)
	return doc.name
