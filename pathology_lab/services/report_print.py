"""Data for the "Lab Report" print format (Diagnostic Report), styled like the website.

Healthcare's own layout reads the patient's age from Patient.dob, which website bookings don't set, and
its reference column only shows reference_from/reference_to. This builds one clean structure instead:
lab details, the patient as booked, and the approved results grouped by department, with each panel's
components under it and out-of-range values flagged.
"""

import base64
import os
import re
from functools import lru_cache

import frappe
from frappe.utils import flt, format_date, format_datetime, get_datetime

from pathology_lab.setup.install import BRAND_NAME

LOGO_PATH = ("public", "images", "logo.svg")
FONTS = {  # family, weight, file under public/fonts
	("Figtree", 400): "Figtree-Regular.ttf",
	("Figtree", 600): "Figtree-SemiBold.ttf",
	("Bricolage Grotesque", 700): "BricolageGrotesque-Bold.ttf",
}
OBS_FIELDS = [
	"name",
	"observation_template",
	"preferred_display_name",
	"parent_observation",
	"has_component",
	"status",
	"docstatus",
	"result_data",
	"result_select",
	"result_text",
	"result_interpretation",
	"note",
	"permitted_unit",
	"method",
	"sample_collection_time",
	"time_of_approval",
	"time_of_result",
	"observation_idx",
	"creation",
]


def pathology_lab_report(diagnostic_report: str) -> dict:
	dr = frappe.get_doc("Diagnostic Report", diagnostic_report)
	dr.check_permission("print")
	booking = _booking(dr)
	observations = _observations(dr.docname) if dr.ref_doctype == "Sales Invoice" and dr.docname else []
	sections, packages, reported = _sections(observations, booking)

	collected = min((o.sample_collection_time for o in observations if o.sample_collection_time), default=None)
	return {
		"lab": _lab(),
		"patient": booking,
		"report_id": dr.name,
		"invoice": dr.docname,
		"referred_by": dr.get("practitioner_name") or "Self",
		"collected_on": format_datetime(collected, "d MMM yyyy, h:mm a") if collected else booking["visit"],
		"reported_on": format_datetime(reported or dr.modified, "d MMM yyyy, h:mm a"),
		"approved": dr.status == "Approved",
		"packages": packages,
		"sections": sections,
		"fonts_css": _fonts_css(),
	}


# --- header ------------------------------------------------------------------------------


def _lab() -> dict:
	s = frappe.get_cached_doc("Website Settings")
	company = s.get("pl_company") or frappe.defaults.get_global_default("company")
	email = frappe.db.get_value("Company", company, "email") if company else None
	return {
		"name": s.get("app_name") or BRAND_NAME,
		"tagline": "Medical laboratory",
		"address": s.get("pl_address_full") or s.get("pl_address") or "",
		"phone": s.get("pl_phone_label") or s.get("pl_phone") or "",
		"email": email or "",
		"logo": _logo_data_uri(),
	}


@lru_cache
def _logo_data_uri() -> str:
	with open(frappe.get_app_path("pathology_lab", *LOGO_PATH), "rb") as f:
		return "data:image/svg+xml;base64," + base64.b64encode(f.read()).decode()


@lru_cache
def _fonts_css() -> str:
	"""The website's fonts, embedded so the PDF renderer needs no network. Missing files fall back to
	the system sans-serif named in the print format's CSS."""
	css = []
	for (family, weight), filename in FONTS.items():
		path = frappe.get_app_path("pathology_lab", "public", "fonts", filename)
		if os.path.exists(path):
			with open(path, "rb") as f:
				data = base64.b64encode(f.read()).decode()
			css.append(
				f"@font-face{{font-family:'{family}';font-weight:{weight};font-style:normal;"
				f"src:url(data:font/ttf;base64,{data}) format('truetype');}}"
			)
	return "\n".join(css)


def _booking(dr) -> dict:
	"""The patient exactly as booked on the website (name, age, gender, mobile)."""
	so = None
	if dr.get("pl_booking"):
		so = frappe.db.get_value(
			"Sales Order",
			dr.pl_booking,
			["name", "pl_patient_name", "pl_age", "pl_gender", "pl_mobile", "delivery_date", "pl_slot"],
			as_dict=True,
		)
	so = so or frappe._dict()
	age = so.pl_age
	gender = so.pl_gender or dr.get("gender") or frappe.db.get_value("Patient", dr.patient, "sex")
	return {
		"name": so.pl_patient_name or dr.patient_name,
		"id": dr.patient,
		"age": f"{age} yrs" if age else "",
		"gender": gender or "",
		"age_num": age or None,
		"mobile": so.pl_mobile or "",
		"booking": so.name or "",
		"visit": " · ".join(x for x in [format_date(so.delivery_date, "d MMM yyyy") if so.delivery_date else "", so.pl_slot or ""] if x),
	}


# --- results -----------------------------------------------------------------------------


def _observations(invoice: str) -> list:
	"""All live Observations of the invoice, including components (which carry no sales_invoice)."""
	rows = frappe.get_all(
		"Observation",
		filters={"sales_invoice": invoice, "docstatus": ["!=", 2], "status": ["!=", "Cancelled"]},
		fields=OBS_FIELDS,
		order_by="creation asc",
	)
	# A panel inside a package keeps the invoice too, so it can come back as a child as well.
	seen = {r.name for r in rows}
	parents = [r.name for r in rows if r.has_component]
	while parents:
		children = frappe.get_all(
			"Observation",
			filters={"parent_observation": ["in", parents], "docstatus": ["!=", 2], "status": ["!=", "Cancelled"]},
			fields=OBS_FIELDS,
			order_by="creation asc",
		)
		children = [c for c in children if c.name not in seen]
		seen.update(c.name for c in children)
		rows += children
		parents = [c.name for c in children if c.has_component]
	return rows


def _sections(observations: list, booking: dict):
	"""([{title, items}], [package names], latest result time).

	A top-level Observation with components is either a website package (its tests are listed by
	department, and its name goes in the header) or a panel (shown as one block with its components).
	"""
	children = {}
	for o in observations:
		children.setdefault(o.parent_observation, []).append(o)
	for kids in children.values():
		kids.sort(key=lambda o: (o.observation_idx or 999, o.creation))

	templates = _templates({o.observation_template for o in observations})
	packages, tests = [], []
	for o in children.get(None, []):
		if o.has_component and templates.get(o.observation_template, {}).get("pl_is_package"):
			packages.append(_label(o))
			tests += children.get(o.name, [])
		else:
			tests.append(o)

	reported = []
	by_dept = {}
	for o in tests:
		items = _items(o, children, templates, booking, reported, level=0)
		if items:
			dept = templates.get(o.observation_template, {}).get("medical_department") or "Investigations"
			by_dept.setdefault(dept, []).extend(items)

	sections = [{"title": dept, "items": items} for dept, items in by_dept.items()]
	return sections, packages, max(reported) if reported else None


def _items(o, children, templates, booking, reported, level):
	if o.has_component:
		rows = []
		for c in children.get(o.name, []):
			rows += _items(c, children, templates, booking, reported, level + 1)
		if not rows:
			return []
		return [{"kind": "panel", "name": _label(o), "level": level, "method": o.method or ""}] + rows

	result = o.result_data or o.result_select or _short_text(o.result_text)
	if o.status != "Approved" or result in (None, "", "Null"):
		return []
	if o.time_of_approval or o.time_of_result:
		reported.append(get_datetime(o.time_of_approval or o.time_of_result))

	reference, low, high = _reference(templates.get(o.observation_template, {}), booking)
	return [
		{
			"kind": "row",
			"level": level,
			"name": _label(o),
			"method": o.method or "",
			"result": result,
			"flag": _flag(result, low, high),
			"unit": o.permitted_unit or templates.get(o.observation_template, {}).get("permitted_unit") or "",
			"reference": reference,
			"notes": [
				x
				for x in (
					o.result_text if o.result_text and result != _short_text(o.result_text) else None,
					o.result_interpretation,
					o.note,
				)
				if x
			],
		}
	]


def _label(o) -> str:
	return o.preferred_display_name or o.observation_template


def _short_text(text):
	return text if text and len(text) <= 24 and "<" not in text else None


def _templates(names: set) -> dict:
	if not names:
		return {}
	rows = frappe.get_all(
		"Observation Template",
		filters={"name": ["in", list(names)]},
		fields=["name", "medical_department", "permitted_unit", "pl_is_package"],
	)
	ranges = frappe.get_all(
		"Observation Reference Range",
		filters={"parent": ["in", list(names)], "parenttype": "Observation Template"},
		fields=[
			"parent",
			"applies_to",
			"age",
			"age_from",
			"from_age_type",
			"age_to",
			"to_age_type",
			"reference_from",
			"reference_to",
			"normal_from",
			"normal_to",
			"conditions",
			"reference_text",
			"short_interpretation",
		],
		order_by="idx asc",
	)
	out = {r.name: {**r, "ranges": []} for r in rows}
	for r in ranges:
		if r.parent in out:
			out[r.parent]["ranges"].append(r)
	return out


RANGE_TEXT = re.compile(r"^\s*(\d+(?:\.\d+)?)\s*(?:-|–|—|to)\s*(\d+(?:\.\d+)?)")
YEARS = {"Years": 1, "Months": 1 / 12, "Days": 1 / 365.2425}


def _reference(template: dict, booking: dict):
	"""(text, low, high) from the first reference range that fits the patient's gender and age."""
	for r in template.get("ranges", []):
		if r.applies_to not in (None, "", "All") and r.applies_to != booking["gender"]:
			continue
		if r.age == "Range" and booking["age_num"] is not None:
			lo = flt(r.age_from) * YEARS.get(r.from_age_type, 1)
			hi = flt(r.age_to) * YEARS.get(r.to_age_type, 1)
			if not lo <= booking["age_num"] <= hi:
				continue

		low, high = r.reference_from, r.reference_to
		if low in (None, "") and high in (None, "") and (flt(r.normal_from) or flt(r.normal_to)):
			low, high = r.normal_from, r.normal_to
		if low not in (None, "") or high not in (None, ""):
			return f"{_num(low)} – {_num(high)}", _as_float(low), _as_float(high)
		text = r.conditions or r.reference_text or r.short_interpretation or ""
		# Ranges kept only as text ("4.0 – 5.6%", "12-16") still flag results.
		m = RANGE_TEXT.match(text or "")
		return text, *((float(m[1]), float(m[2])) if m else (None, None))
	return "", None, None


def _flag(result, low, high) -> str:
	value = _as_float(result)
	if value is None:
		return ""
	if low is not None and value < low:
		return "L"
	if high is not None and high > (low or 0) and value > high:
		return "H"
	return ""


def _as_float(value):
	try:
		return float(str(value).strip())
	except (TypeError, ValueError):
		return None


def _num(value) -> str:
	f = _as_float(value)
	if f is None:
		return str(value or "")
	return f"{f:g}"
