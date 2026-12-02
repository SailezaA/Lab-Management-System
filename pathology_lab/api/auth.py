"""Session helpers for the website's staff area (called with a forwarded staff sid)."""

import frappe

from pathology_lab.services.staff import is_staff


@frappe.whitelist(methods=["GET"])
def whoami() -> dict:
	user = frappe.session.user
	return {
		"user": user,
		"fullName": frappe.utils.get_fullname(user),
		"isStaff": is_staff(user),
	}


@frappe.whitelist(methods=["GET"])
def csrf() -> str:
	from frappe.sessions import get_csrf_token

	return get_csrf_token()
