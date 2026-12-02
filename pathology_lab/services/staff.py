"""Who counts as website staff (the /admin and /desk pages)."""

import frappe

STAFF_ROLE = "Lab Staff"
WEBSITE_ROLE = "Lab Website"  # the integration user the website calls Frappe with

STAFF_ROLES = (STAFF_ROLE, "System Manager")


def is_staff(user: str | None = None) -> bool:
	user = user or frappe.session.user
	if user == "Administrator":
		return True
	return user != "Guest" and not set(STAFF_ROLES).isdisjoint(frappe.get_roles(user))


def require_staff(message: str):
	# Explicit check rather than frappe.only_for, which is a no-op under tests.
	if not is_staff():
		frappe.throw(message, frappe.PermissionError)
