"""Idempotent setup run on install and after every migrate."""

import frappe
from frappe.permissions import add_permission, update_permission_property

from pathology_lab.services.staff import STAFF_ROLE, WEBSITE_ROLE

ROLES = {STAFF_ROLE: 1, WEBSITE_ROLE: 0}  # role -> desk access

# The app keeps no DocTypes of its own: the website is managed through these standard DocTypes.
EXTRA_PERMS = {
	"Observation Template": {STAFF_ROLE: ("read", "write", "create")},  # tests and packages
	"Lab Test Template": {STAFF_ROLE: ("read",)},  # the old catalogue, kept for reference
	# Saving a new offer price makes healthcare update the linked Item and Item Price.
	"Item": {STAFF_ROLE: ("read", "write")},
	"Item Price": {STAFF_ROLE: ("read", "write", "create")},
	"Price List": {STAFF_ROLE: ("read",)},
	"Medical Department": {STAFF_ROLE: ("read", "write", "create")},  # website categories
	"Diagnosis": {STAFF_ROLE: ("read", "write", "create")},  # website conditions
	"Practitioner Schedule": {STAFF_ROLE: ("read", "write")},  # collection slots
	"Website Settings": {STAFF_ROLE: ("read", "write")},  # Lab Website tab
	"Sales Order": {STAFF_ROLE: ("read", "write")},  # website bookings
	"Customer": {STAFF_ROLE: ("read",)},
	# Lab work: paying a booking makes healthcare create these from the Sales Invoice.
	"Sample Collection": {STAFF_ROLE: ("read", "write", "submit")},
	"Observation": {STAFF_ROLE: ("read", "write", "create", "submit")},
	"Diagnostic Report": {STAFF_ROLE: ("read", "write", "print")},
	"Specimen": {STAFF_ROLE: ("read", "create")},
	"Lab Test": {STAFF_ROLE: ("read", "print")},  # reports of bookings made before Observation Templates
	"Patient": {STAFF_ROLE: ("read",)},
}

VISIT_SCHEDULE = "Lab Visit Slots"
WEEKDAYS = ("Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday")
# from, to, good for fasting
DEFAULT_SLOTS = [
	("06:30:00", "08:00:00", 1),
	("08:00:00", "09:30:00", 1),
	("09:30:00", "11:00:00", 0),
	("13:00:00", "14:30:00", 0),
	("16:00:00", "17:30:00", 0),
]


def ensure_roles():
	for role, desk in ROLES.items():
		if not frappe.db.exists("Role", role):
			frappe.get_doc({"doctype": "Role", "role_name": role, "desk_access": desk}).insert(ignore_permissions=True)


def ensure_permissions():
	for doctype, roles in EXTRA_PERMS.items():
		if not frappe.db.exists("DocType", doctype):
			continue
		for role, ptypes in roles.items():
			add_permission(doctype, role, 0)  # no-op if the row already exists
			for ptype in ptypes:
				update_permission_property(doctype, role, 0, ptype, 1, validate=False)


def ensure_healthcare_settings():
	"""Submitting a booking's Sales Invoice creates its Sample Collection, Observations and Diagnostic Report.
	Lab Tests are no longer made from invoices: the same Items would otherwise get both."""
	if not frappe.db.exists("DocType", "Healthcare Settings"):
		return
	meta = frappe.get_meta("Healthcare Settings")
	for field, value in (("create_observation_on_si_submit", 1), ("create_lab_test_on_si_submit", 0)):
		if meta.has_field(field) and frappe.db.get_single_value("Healthcare Settings", field) != value:
			frappe.db.set_single_value("Healthcare Settings", field, value)


def ensure_item_group(group: str | None = None) -> str:
	group = group or frappe.db.get_single_value("Website Settings", "pl_default_lab_test_group") or "Laboratory"
	if not frappe.db.exists("Item Group", group):
		frappe.get_doc(
			{"doctype": "Item Group", "item_group_name": group, "parent_item_group": "All Item Groups", "is_group": 0}
		).insert(ignore_permissions=True)
	return group


def ensure_visit_schedule() -> str:
	"""Practitioner Schedule holding the lab-visit slots, every weekday by default."""
	if not frappe.db.exists("Practitioner Schedule", VISIT_SCHEDULE):
		frappe.get_doc(
			{
				"doctype": "Practitioner Schedule",
				"schedule_name": VISIT_SCHEDULE,
				"time_slots": [
					{"day": day, "from_time": start, "to_time": end, "pl_good_for_fasting": fasting}
					for day in WEEKDAYS
					for start, end, fasting in DEFAULT_SLOTS
				],
			}
		).insert(ignore_permissions=True)
	return VISIT_SCHEDULE


def ensure_settings():
	"""Fill the Lab Website tab of Website Settings. Singles don't apply custom-field defaults by themselves."""
	ensure_visit_schedule()
	settings = frappe.get_single("Website Settings")
	changed = False
	for df in frappe.get_meta("Website Settings").fields:
		if df.fieldname.startswith("pl_") and df.default and settings.get(df.fieldname) in (None, ""):
			settings.set(df.fieldname, df.default)
			changed = True
	defaults = {
		"pl_collection_schedule": ensure_visit_schedule,
		"pl_company": lambda: frappe.defaults.get_global_default("company") or frappe.db.get_value("Company", {}),
	}
	for fieldname, get_default in defaults.items():
		if not settings.get(fieldname):
			value = get_default()
			if value:
				settings.set(fieldname, value)
				changed = True
	if changed:
		settings.flags.ignore_permissions = True
		settings.flags.ignore_mandatory = True
		settings.save()


BRAND_NAME = "Pathology Lab"
BRAND_LOGO = "/assets/pathology_lab/images/logo.svg"


def ensure_branding():
	"""Lab name and logo on the ERP desk and its login page, matching the website.
	Only replaces Frappe's own defaults, never a name or logo someone has set."""
	for doctype, field, value, replaceable in (
		("Website Settings", "app_name", BRAND_NAME, ("Frappe", "ERPNext")),
		("Website Settings", "app_logo", BRAND_LOGO, ()),
		("Website Settings", "favicon", BRAND_LOGO, ()),
		("Navbar Settings", "app_logo", BRAND_LOGO, ()),
		("System Settings", "app_name", BRAND_NAME, ("Frappe", "ERPNext")),
	):
		if not frappe.db.exists("DocType", doctype) or not frappe.get_meta(doctype).has_field(field):
			continue
		current = frappe.db.get_single_value(doctype, field)
		if not current or current in replaceable:
			frappe.db.set_single_value(doctype, field, value)


REPORT_FORMAT = "Lab Report"


def ensure_report_format():
	"""Make Pathology Lab's "Lab Report" the Diagnostic Report default, so ERP Print and the website PDF match.
	Only replaces no default or healthcare's own; a format the lab picked stays."""
	if not frappe.db.exists("Print Format", {"name": REPORT_FORMAT, "disabled": 0}):
		return
	current = frappe.get_meta("Diagnostic Report").default_print_format
	if current in (None, "", "Standard", "Diagnostic Report"):
		from frappe.custom.doctype.property_setter.property_setter import make_property_setter

		make_property_setter(
			"Diagnostic Report", None, "default_print_format", REPORT_FORMAT, "Data", for_doctype=True
		)


def before_install():
	ensure_roles()


def before_migrate():
	ensure_roles()


def after_install():
	after_migrate()


def after_migrate():
	ensure_roles()
	ensure_permissions()
	ensure_settings()
	ensure_branding()
	ensure_report_format()
	ensure_healthcare_settings()
	from pathology_lab.services.billing import ensure_payment_modes

	ensure_payment_modes()
	from pathology_lab.services.catalog import clear_cache

	clear_cache()
