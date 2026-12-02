"""Lab work behind a booking, done with healthcare's own documents, and the booking status that follows it.

- Paying a booking submits its Sales Invoice with the booking's patient. Healthcare then creates a
  Sample Collection, the Observations and a Diagnostic Report for the booked Observation Templates.
  The app tags the Sample Collection and Diagnostic Report with the booking (pl_booking).
- The lab presses Collect on the Sample Collection, which creates the Observations, enters the
  results and approves them. Healthcare marks the Diagnostic Report Approved once every result is.
- The booking moves to Collected once the sample is in, and to Completed once the report is approved.
Status only ever moves forward, and a cancelled booking is never touched.
"""

from __future__ import annotations

import frappe
from frappe import _
from frappe.utils import cint

FLOW = ("Requested", "Confirmed", "Collected", "Completed")
TEMPLATE = "Observation Template"
# Healthcare calls a Sample Collection "Partly Collected" whenever a row is still Open, even when none is
# collected, so only "Collected" (or an Observation existing) means the sample is in.
COLLECTED = ("Collected",)


# ---------------------------------------------------------------- what was booked


def booked_items(so_name: str) -> list[dict]:
	"""Booked tests and packages, one per template: {template, lab_template, name}.
	lab_template is set on bookings made before Observation Templates, whose reports are Lab Tests."""
	rows: dict[str, dict] = {}
	for r in frappe.get_all(
		"Sales Order Item",
		filters={"parent": so_name, "parenttype": "Sales Order"},
		fields=["pl_observation_template", "pl_lab_test_template", "item_name"],
		order_by="idx asc",
	):
		key = r.pl_observation_template or r.pl_lab_test_template
		if key and key not in rows:
			rows[key] = {"template": r.pl_observation_template, "lab_template": r.pl_lab_test_template, "name": r.item_name or key}
	return list(rows.values())


def legacy_lab_tests(so_name: str) -> dict[str, dict]:
	"""Lab Tests of a booking made before the switch to Observation Templates, by Lab Test Template."""
	if not frappe.get_meta("Lab Test").has_field("pl_booking"):
		return {}
	return {
		lt.template: lt
		for lt in frappe.get_all(
			"Lab Test",
			filters={"pl_booking": so_name, "docstatus": ["!=", 2]},
			fields=["name", "template", "lab_test_name", "docstatus", "result_date", "modified"],
			order_by="creation asc",
		)
	}


def leaf_count(template: str, _depth: int = 0) -> int:
	"""Results a template asks for: 1 for a single test, the sum of its components otherwise."""
	components = frappe.get_all(
		"Observation Component",
		filters={"parenttype": TEMPLATE, "parent": template},
		pluck="observation_template",
	)
	if not components or _depth > 5:
		return 1
	return sum(leaf_count(c, _depth + 1) for c in components)


# ---------------------------------------------------------------- the booking's lab documents


def booking_for_invoice(invoice: str | None) -> str | None:
	from pathology_lab.services.booking import is_booking

	if not invoice:
		return None
	for so in frappe.get_all(
		"Sales Invoice Item",
		filters={"parent": invoice, "parenttype": "Sales Invoice", "sales_order": ["is", "set"]},
		pluck="sales_order",
		distinct=True,
	):
		if is_booking(so):
			return so
	return None


def set_booking(doc, method=None):
	"""before_insert of Sample Collection and Diagnostic Report: link them to the website booking."""
	if doc.get("pl_booking"):
		return
	ref_doctype = doc.get("reference_doc") or doc.get("ref_doctype")
	ref_name = doc.get("reference_name") or doc.get("docname")
	if ref_doctype != "Sales Invoice":
		return
	doc.pl_booking = booking_for_invoice(ref_name)
	# Website patients give an age, not a date of birth, so healthcare leaves the age blank on the report.
	age_field = "patient_age" if doc.doctype == "Sample Collection" else "age"
	if doc.pl_booking and not doc.get(age_field):
		age = frappe.db.get_value("Sales Order", doc.pl_booking, "pl_age")
		if age is not None:
			doc.set(age_field, _("{0} Year(s)").format(age))


def sample_collection_for(so_name: str) -> dict | None:
	return frappe.db.get_value(
		"Sample Collection",
		{"pl_booking": so_name, "docstatus": ["!=", 2]},
		["name", "status", "docstatus"],
		as_dict=True,
		order_by="creation desc",
	)


def diagnostic_report_for(so_name: str) -> dict | None:
	return frappe.db.get_value(
		"Diagnostic Report",
		{"pl_booking": so_name, "docstatus": ["!=", 2]},
		["name", "status", "modified"],
		as_dict=True,
		order_by="creation desc",
	)


def observations_for(so_name: str) -> list[dict]:
	from pathology_lab.services.billing import invoices_for

	invoices = invoices_for(so_name)
	if not invoices:
		return []
	fields = ["name", "observation_template", "parent_observation", "has_component", "status", "docstatus", "modified"]
	live = {"docstatus": ["!=", 2], "status": ["!=", "Cancelled"]}
	found = frappe.get_all("Observation", filters={"sales_invoice": ["in", invoices], **live}, fields=fields, order_by="creation asc")
	# Healthcare leaves sales_invoice empty on the results it creates under a package when the sample is
	# collected, so follow parent_observation down from what the invoice has.
	seen = {o.name for o in found}
	parents = [o.name for o in found if o.has_component]
	while parents:
		children = frappe.get_all(
			"Observation", filters={"parent_observation": ["in", parents], **live}, fields=fields, order_by="creation asc"
		)
		children = [c for c in children if c.name not in seen]
		seen.update(c.name for c in children)
		found += children
		parents = [c.name for c in children if c.has_component]
	return found


def _is_approved(obs) -> bool:
	return obs.docstatus == 1 and obs.status == "Approved"


def progress(so_name: str) -> list[dict]:
	"""One row per booked test or package: {template, name, state, approved, total, released, lab_test}.

	state is "awaiting" (no result yet), "processing" (sample in, results pending) or "ready".
	"""
	observations = observations_for(so_name)
	children: dict[str | None, list[dict]] = {}
	for o in observations:
		children.setdefault(o.parent_observation or None, []).append(o)

	def leaves(obs) -> list[dict]:
		kids = children.get(obs.name) or []
		if not kids:
			return [] if obs.has_component else [obs]
		return [leaf for k in kids for leaf in leaves(k)]

	roots = {}
	for o in children.get(None, []):
		roots.setdefault(o.observation_template, o)

	legacy = legacy_lab_tests(so_name)
	rows = []
	for item in booked_items(so_name):
		lab_test = legacy.get(item["lab_template"]) if item["lab_template"] else None
		if lab_test:  # booked before Observation Templates: its report is a Lab Test
			ready = lab_test.docstatus == 1
			rows.append(
				{
					**item,
					"state": "ready" if ready else "processing",
					"approved": int(ready),
					"total": 1,
					"released": lab_test.modified if ready else None,
					"lab_test": lab_test.name,
					"expected": lab_test.result_date,
				}
			)
			continue
		template = item["template"]
		root = roots.get(template) if template else None
		found = leaves(root) if root else []
		approved = [o for o in found if _is_approved(o)]
		total = leaf_count(template) if template else 1
		state = "ready" if template and len(approved) >= total else ("processing" if found else "awaiting")
		rows.append(
			{
				**item,
				"state": state,
				"approved": len(approved),
				"total": total,
				"released": max((o.modified for o in approved), default=None) if state == "ready" else None,
				"lab_test": None,
				"expected": None,
			}
		)
	return rows


# ---------------------------------------------------------------- booking status


def advance_booking(so_name: str, to: str, source: str) -> bool:
	"""Move a booking forward to `to` (never back, never out of Cancelled). Returns True if it moved."""
	from pathology_lab.services import billing
	from pathology_lab.services.booking import is_booking

	if not is_booking(so_name):
		return False
	so = frappe.get_doc("Sales Order", so_name)
	current = so.pl_status or "Requested"
	if current not in FLOW or so.docstatus == 2 or FLOW.index(to) <= FLOW.index(current):
		return False
	billing.submit_booking(so)
	so.db_set("pl_status", to, notify=True)
	so.add_comment("Info", _("Booking status: {0} (from {1})").format(to, source))
	return True


def sync_booking_status(so_name: str, source: str) -> None:
	"""Collected once the sample is in; Completed once the Diagnostic Report (or every booked result) is approved."""
	report = diagnostic_report_for(so_name)
	rows = progress(so_name)
	if (report and report.status == "Approved") or (rows and all(r["state"] == "ready" for r in rows)):
		advance_booking(so_name, "Completed", source)
		return
	collection = sample_collection_for(so_name)
	if any(r["state"] != "awaiting" for r in rows) or (collection and collection.status in COLLECTED):
		advance_booking(so_name, "Collected", source)


def _booking_of(doc) -> str | None:
	if doc.doctype == "Sample Collection":
		return doc.get("pl_booking")
	# Observation
	if doc.get("sales_invoice"):
		return booking_for_invoice(doc.sales_invoice)
	if doc.get("reference_doctype") == "Sample Collection" and doc.get("reference_docname"):
		return frappe.db.get_value("Sample Collection", doc.reference_docname, "pl_booking")
	return None


def on_lab_change(doc, method=None):
	"""Sample Collection / Observation hooks. Never blocks the lab's own work."""
	so_name = _booking_of(doc)
	if not so_name:
		return
	frappe.db.savepoint("pl_lab_sync")
	try:
		sync_booking_status(so_name, doc.name)
	except Exception:
		frappe.db.rollback(save_point="pl_lab_sync")
		frappe.log_error(title="Pathology Lab: could not sync booking status from lab work")


def reports_summary(so_name: str) -> tuple[int, int]:
	"""(ready, total) booked tests and packages, for the front desk's "Reports X/Y"."""
	rows = progress(so_name)
	return sum(cint(r["state"] == "ready") for r in rows), len(rows)
