"""Public catalogue RPC. Called server-to-server by the website with the Lab Website API token."""

import frappe
from frappe import _
from frappe.utils import flt

from pathology_lab.services import catalog as svc


@frappe.whitelist(methods=["GET"])
def get_catalog() -> dict:
	return svc.get_catalog()


@frappe.whitelist(methods=["GET"])
def search_tests(
	q: str = "",
	category: str = "All",
	max_price: float | None = None,
	fasting: str = "any",
	sample: str = "any",
	sort: str = "relevance",
) -> dict:
	if sort not in svc.SORTS:
		sort = "relevance"
	if fasting not in ("any", "yes", "no"):
		fasting = "any"
	return svc.search(
		svc.get_catalog()["tests"],
		q=q,
		category=category or "All",
		max_price=flt(max_price) if max_price not in (None, "") else None,
		fasting=fasting,
		sample=sample or "any",
		sort=sort,
	)


@frappe.whitelist(methods=["GET"])
def get_test(slug: str) -> dict:
	tests = svc.get_catalog()["tests"]
	test = next((t for t in tests if t["id"] == slug), None)
	if not test:
		raise frappe.DoesNotExistError(_("Test not found"))
	return {"test": test, "related": svc.related_tests(tests, test)}
