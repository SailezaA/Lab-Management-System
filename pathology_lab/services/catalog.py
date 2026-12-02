"""Website catalogue built from standard Healthcare / Frappe DocTypes plus pl_* custom fields.

- Tests:       Observation Template, not a package (pl_is_package unticked)
- Packages:    Observation Template with pl_is_package; included tests are its observation_component rows
- Categories:  Medical Department (Observation Template.medical_department)
- Conditions:  Diagnosis with a pl_key; linked to tests via Observation Template.pl_conditions
- Settings:    Website Settings (Lab Website tab)
- Visit slots: Practitioner Schedule named in Website Settings.pl_collection_schedule

Paying a booking invoices these templates' Items, and healthcare turns that into a Sample Collection,
Observations and a Diagnostic Report.

The result is cached and cleared whenever a source document changes (see hooks.doc_events).
"""

from __future__ import annotations

import datetime

import frappe
from frappe.utils import cint, flt, get_time, getdate

CACHE_KEY = "pathology_lab:website_catalog"
CACHE_TTL = 60  # seconds; also invalidated on every relevant save

SORTS = ("relevance", "price-asc", "price-desc", "discount")
TEMPLATE = "Observation Template"
WEEKDAYS = ("Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday")


# --- settings & collection slots ------------------------------------------------------


def _as_time(value) -> datetime.time:
	if isinstance(value, datetime.timedelta):
		secs = int(value.total_seconds()) % 86400
		return datetime.time(secs // 3600, secs % 3600 // 60)
	return get_time(value)


def _clock(t: datetime.time) -> tuple[str, str]:
	hour = t.hour % 12 or 12
	return f"{hour}:{t.minute:02d}", "AM" if t.hour < 12 else "PM"


def slot_label(from_time, to_time) -> str:
	"""6:30 – 8:00 AM, or 11:30 AM – 1:00 PM when the slot crosses noon."""
	(a, am), (b, bm) = _clock(_as_time(from_time)), _clock(_as_time(to_time))
	return f"{a} – {b} {bm}" if am == bm else f"{a} {am} – {b} {bm}"


def _schedule_rows(schedule: str | None, day: str | None = None) -> list[dict]:
	if not schedule:
		return []
	filters = {"parenttype": "Practitioner Schedule", "parent": schedule, "parentfield": "time_slots"}
	if day:
		filters["day"] = day
	rows = frappe.get_all(
		"Healthcare Schedule Time Slot",
		filters=filters,
		fields=["day", "from_time", "to_time", "pl_good_for_fasting"],
		order_by="from_time asc, idx asc",
	)
	return rows if not frappe.db.get_value("Practitioner Schedule", schedule, "disabled") else []


def _distinct_slots(rows: list[dict]) -> list[dict]:
	slots: dict[str, dict] = {}
	for r in rows:
		label = slot_label(r.from_time, r.to_time)
		slot = slots.setdefault(label, {"label": label, "goodForFasting": False})
		slot["goodForFasting"] = slot["goodForFasting"] or bool(r.pl_good_for_fasting)
	return list(slots.values())


def collection_schedule() -> str | None:
	return frappe.db.get_single_value("Website Settings", "pl_collection_schedule")


def slots_for_date(date) -> list[str]:
	"""Slot labels offered on the weekday of `date` (read live, not from the cache)."""
	day = WEEKDAYS[getdate(date).weekday()]
	return [s["label"] for s in _distinct_slots(_schedule_rows(collection_schedule(), day))]


def slots_by_day(schedule: str | None) -> dict[str, list[dict]]:
	"""{weekday: [slot, ...]} for every weekday, so the booking page only offers slots that day has."""
	rows = _schedule_rows(schedule)
	return {day: _distinct_slots([r for r in rows if r.day == day]) for day in WEEKDAYS}


def get_settings() -> dict:
	s = frappe.get_cached_doc("Website Settings")
	return {
		"phone": s.get("pl_phone") or "",
		"phoneLabel": s.get("pl_phone_label") or "",
		"mapsUrl": s.get("pl_maps_url") or "",
		"address": s.get("pl_address") or "",
		"addressFull": s.get("pl_address_full") or "",
		"timeZone": s.get("pl_time_zone") or "Asia/Kathmandu",
		"openHour": cint(s.get("pl_open_hour")),
		"closeHour": cint(s.get("pl_close_hour")),
		"showDiscounts": bool(s.get("pl_show_discounts")),
		"bookingDaysAhead": cint(s.get("pl_booking_days_ahead")) or 6,
		# Every slot in the week; kept for older cached frontends. Booking uses slotsByDay.
		"slots": _distinct_slots(_schedule_rows(s.get("pl_collection_schedule"))),
		"slotsByDay": slots_by_day(s.get("pl_collection_schedule")),
	}


# --- tests, packages, categories, conditions -----------------------------------------


def category_labels() -> dict[str, str]:
	"""Medical Department name -> label shown on the website."""
	return {
		d.name: d.pl_web_label or d.name
		for d in frappe.get_all("Medical Department", fields=["name", "pl_web_label"])
	}


def _condition_keys() -> dict[str, str]:
	"""Diagnosis name -> website key, for diagnoses that are on the website."""
	return dict(
		frappe.get_all("Diagnosis", filters={"pl_key": ["is", "set"]}, fields=["name", "pl_key"], as_list=True)
	)


def _listed(packages: bool) -> list[dict]:
	return frappe.get_all(
		TEMPLATE,
		filters={"pl_web_listed": 1, "pl_disabled": 0, "pl_slug": ["is", "set"], "pl_is_package": 1 if packages else 0},
		fields=[
			"name", "pl_slug", "abbr", "observation", "preferred_display_name", "pl_aka", "medical_department",
			"sample", "pl_fasting_hours", "pl_report_time", "pl_parameters", "pl_mrp", "rate", "pl_web_about",
			"pl_for_who",
		],
		order_by="pl_sort_order asc, observation asc",
	)


def _listed_tests() -> list[dict]:
	rows = _listed(packages=False)
	labels, keys = category_labels(), _condition_keys()
	conds: dict[str, list[str]] = {}
	for c in frappe.get_all(
		"Patient Encounter Diagnosis",
		filters={"parenttype": TEMPLATE, "parentfield": "pl_conditions"},
		fields=["parent", "diagnosis"],
		order_by="idx asc",
	):
		if c.diagnosis in keys:
			conds.setdefault(c.parent, []).append(keys[c.diagnosis])

	tests = []
	for r in rows:
		price = flt(r.rate)
		tests.append(
			{
				"id": r.pl_slug,
				"template": r.name,
				"code": r.abbr or "",
				"name": r.preferred_display_name or r.observation,
				"aka": r.pl_aka or "",
				"cat": labels.get(r.medical_department) or "Other",
				"sample": r.sample or "Blood",
				"fast": cint(r.pl_fasting_hours),
				"tat": r.pl_report_time or "",
				"params": cint(r.pl_parameters) or 1,
				"mrp": max(flt(r.pl_mrp), price),
				"price": price,
				"cond": conds.get(r.name, []),
				"about": r.pl_web_about or "",
			}
		)
	return tests


def _packages(tests_by_template: dict[str, dict]) -> list[dict]:
	pkgs = _listed(packages=True)
	items: dict[str, list[str]] = {}
	for it in frappe.get_all(
		"Observation Component",
		filters={
			"parenttype": TEMPLATE,
			"parentfield": "observation_component",
			"parent": ["in", [p.name for p in pkgs] or [""]],
		},
		fields=["parent", "observation_template"],
		order_by="idx asc",
	):
		items.setdefault(it.parent, []).append(it.observation_template)

	out = []
	for p in pkgs:
		included = [tests_by_template[t] for t in items.get(p.name, []) if t in tests_by_template]
		if not included:
			continue
		out.append(
			{
				"id": p.pl_slug,
				"name": p.preferred_display_name or p.observation,
				"price": flt(p.rate),
				"forWho": p.pl_for_who or "",
				"tests": [t["id"] for t in included],
				"items": [{"id": t["id"], "name": t["name"]} for t in included],
				"mrp": sum(t["mrp"] for t in included),
				"fast": max((t["fast"] for t in included), default=0),
				"params": sum(t["params"] for t in included),
			}
		)
	return out


def build_catalog() -> dict:
	tests = _listed_tests()
	by_template = {t["template"]: t for t in tests}
	categories = [
		d.pl_web_label or d.name
		for d in frappe.get_all(
			"Medical Department", fields=["name", "pl_web_label"], order_by="pl_sort_order asc, name asc"
		)
	]
	used = {t["cat"] for t in tests}
	conditions = frappe.get_all(
		"Diagnosis",
		filters={"pl_key": ["is", "set"]},
		fields=["pl_key as k", "name as l", "pl_show_on_home as showOnHome"],
		order_by="pl_sort_order asc, name asc",
	)
	for c in conditions:
		c["showOnHome"] = bool(c["showOnHome"])
	return {
		"settings": get_settings(),
		"categories": ["All", *dict.fromkeys(c for c in categories if c in used)],
		"conditions": conditions,
		"tests": [{k: v for k, v in t.items() if k != "template"} for t in tests],
		"packages": _packages(by_template),
	}


def get_catalog() -> dict:
	cached = frappe.cache.get_value(CACHE_KEY)
	if cached:
		return cached
	catalog = build_catalog()
	frappe.cache.set_value(CACHE_KEY, catalog, expires_in_sec=CACHE_TTL)
	return catalog


def clear_cache(*_args, **_kwargs):
	frappe.cache.delete_value(CACHE_KEY)


# --- search (same rules as the website's client-side preview) ------------------------


def _haystack(t: dict) -> str:
	return " ".join([t["name"], t["aka"], t["code"], t["cat"], *t["cond"]]).lower()


def matches_query(t: dict, q: str) -> bool:
	if not q:
		return True
	hay = _haystack(t)
	return all(w in hay for w in q.split())


def off_pct(mrp: float, price: float) -> int:
	return round((1 - price / mrp) * 100) if mrp > 0 else 0


def search(
	tests: list[dict],
	q: str = "",
	category: str = "All",
	max_price: float | None = None,
	fasting: str = "any",
	sample: str = "any",
	sort: str = "relevance",
) -> dict:
	q = (q or "").strip().lower()

	def passes(t):
		if not matches_query(t, q):
			return False
		if max_price is not None and t["price"] > max_price:
			return False
		if fasting == "yes" and not t["fast"]:
			return False
		if fasting == "no" and t["fast"]:
			return False
		if sample not in ("any", "", None) and t["sample"] != sample:
			return False
		return True

	base = [t for t in tests if passes(t)]
	counts: dict[str, int] = {"All": len(base)}
	for t in base:
		counts[t["cat"]] = counts.get(t["cat"], 0) + 1

	results = [t for t in base if category in ("All", "", None) or t["cat"] == category]
	if sort == "price-asc":
		results.sort(key=lambda t: t["price"])
	elif sort == "price-desc":
		results.sort(key=lambda t: -t["price"])
	elif sort == "discount":
		results.sort(key=lambda t: -off_pct(t["mrp"], t["price"]))

	return {"results": results, "categoryCounts": counts, "total": len(results)}


def related_tests(tests: list[dict], test: dict, limit: int = 3) -> list[dict]:
	same = [t for t in tests if t["id"] != test["id"] and t["cat"] == test["cat"]]
	if len(same) < limit:
		same += [
			t
			for t in tests
			if t["id"] != test["id"] and t["cat"] != test["cat"] and set(t["cond"]) & set(test["cond"])
		]
	return same[:limit]
