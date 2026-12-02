app_name = "pathology_lab"
app_title = "Pathology Lab"
app_publisher = "Pragya"
app_description = "Business Website"
app_email = "pragyaawasthi248@gmail.com"
app_license = "mit"

# Apps
# ------------------

required_apps = ["erpnext", "healthcare"]

# Each item in the list will be shown as an app in the apps page
# add_to_apps_screen = [
# 	{
# 		"name": "pathology_lab",
# 		"logo": "/assets/pathology_lab/logo.png",
# 		"title": "Pathology Lab",
# 		"route": "/pathology_lab",
# 		"has_permission": "pathology_lab.api.permission.has_app_permission"
# 	}
# ]

# Includes in <head>
# ------------------

# include js, css files in header of desk.html
# Lab theme for the ERP desk, matching the patient website (terracotta + cream).
app_include_css = "/assets/pathology_lab/css/desk.css"
# app_include_js = "/assets/pathology_lab/js/pathology_lab.js"

# include js, css files in header of web template (the ERP's own /login page)
web_include_css = "/assets/pathology_lab/css/desk.css"
# web_include_js = "/assets/pathology_lab/js/pathology_lab.js"

# include custom scss in every website theme (without file extension ".scss")
# website_theme_scss = "pathology_lab/public/scss/website"

# include js, css files in header of web form
# webform_include_js = {"doctype": "public/js/doctype.js"}
# webform_include_css = {"doctype": "public/css/doctype.css"}

# include js in page
# page_js = {"page" : "public/js/file.js"}

# include js in doctype views
# doctype_js = {"doctype" : "public/js/doctype.js"}
# doctype_list_js = {"doctype" : "public/js/doctype_list.js"}
# doctype_tree_js = {"doctype" : "public/js/doctype_tree.js"}
# doctype_calendar_js = {"doctype" : "public/js/doctype_calendar.js"}

# Svg Icons
# ------------------
# include app icons in desk
# app_include_icons = "pathology_lab/public/icons.svg"

# Home Pages
# ----------

# application home page (will override Website Settings)
# home_page = "login"

# website user home page (by Role)
# role_home_page = {
# 	"Role": "home_page"
# }

# Generators
# ----------

# automatically create page for each record of this doctype
# website_generators = ["Web Page"]

# Jinja
# ----------

# add methods and filters to jinja environment
# jinja = {
# 	"methods": "pathology_lab.utils.jinja_methods",
# 	"filters": "pathology_lab.utils.jinja_filters"
# }

# Installation
# ------------

# before_install = "pathology_lab.install.before_install"
# after_install = "pathology_lab.install.after_install"

# Uninstallation
# ------------

# before_uninstall = "pathology_lab.uninstall.before_uninstall"
# after_uninstall = "pathology_lab.uninstall.after_uninstall"

# Integration Setup
# ------------------
# To set up dependencies/integrations with other apps
# Name of the app being installed is passed as an argument

# before_app_install = "pathology_lab.utils.before_app_install"
# after_app_install = "pathology_lab.utils.after_app_install"

# Integration Cleanup
# -------------------
# To clean up dependencies/integrations with other apps
# Name of the app being uninstalled is passed as an argument

# before_app_uninstall = "pathology_lab.utils.before_app_uninstall"
# after_app_uninstall = "pathology_lab.utils.after_app_uninstall"

# Desk Notifications
# ------------------
# See frappe.core.notifications.get_notification_config

# notification_config = "pathology_lab.notifications.get_notification_config"

# Permissions
# -----------
# Permissions evaluated in scripted ways

# permission_query_conditions = {
# 	"Event": "frappe.desk.doctype.event.event.get_permission_query_conditions",
# }
#
# has_permission = {
# 	"Event": "frappe.desk.doctype.event.event.has_permission",
# }

# DocType Class
# ---------------
# Override standard doctype classes

# override_doctype_class = {
# 	"ToDo": "custom_app.overrides.CustomToDo"
# }

# Document Events
# ---------------
# Hook on document methods and events

# doc_events = {
# 	"*": {
# 		"on_update": "method",
# 		"on_cancel": "method",
# 		"on_trash": "method"
# 	}
# }

# Scheduled Tasks
# ---------------

# scheduler_events = {
# 	"all": [
# 		"pathology_lab.tasks.all"
# 	],
# 	"daily": [
# 		"pathology_lab.tasks.daily"
# 	],
# 	"hourly": [
# 		"pathology_lab.tasks.hourly"
# 	],
# 	"weekly": [
# 		"pathology_lab.tasks.weekly"
# 	],
# 	"monthly": [
# 		"pathology_lab.tasks.monthly"
# 	],
# }

# Testing
# -------

# before_tests = "pathology_lab.install.before_tests"

# Overriding Methods
# ------------------------------
#
# override_whitelisted_methods = {
# 	"frappe.desk.doctype.event.event.get_events": "pathology_lab.event.get_events"
# }
#
# each overriding function accepts a `data` argument;
# generated from the base implementation of the doctype dashboard,
# along with any modifications made in other Frappe apps
# override_doctype_dashboards = {
# 	"Task": "pathology_lab.task.get_dashboard_data"
# }

# exempt linked doctypes from being automatically cancelled
#
# auto_cancel_exempted_doctypes = ["Auto Repeat"]

# Ignore links to specified DocTypes when deleting documents
# -----------------------------------------------------------

# ignore_links_on_delete = ["Communication", "ToDo"]

# Request Events
# ----------------
# before_request = ["pathology_lab.utils.before_request"]
# after_request = ["pathology_lab.utils.after_request"]

# Job Events
# ----------
# before_job = ["pathology_lab.utils.before_job"]
# after_job = ["pathology_lab.utils.after_job"]

# User Data Protection
# --------------------

# user_data_fields = [
# 	{
# 		"doctype": "{doctype_1}",
# 		"filter_by": "{filter_by}",
# 		"redact_fields": ["{field_1}", "{field_2}"],
# 		"partial": 1,
# 	},
# 	{
# 		"doctype": "{doctype_2}",
# 		"filter_by": "{filter_by}",
# 		"partial": 1,
# 	},
# 	{
# 		"doctype": "{doctype_3}",
# 		"strict": False,
# 	},
# 	{
# 		"doctype": "{doctype_4}"
# 	}
# ]

# Authentication and authorization
# --------------------------------

# auth_hooks = [
# 	"pathology_lab.auth.validate"
# ]

# Automatically update python controller files with type annotations for this app.
# export_python_type_annotations = True

# default_log_clearing_doctypes = {
# 	"Logging DocType Name": 30  # days to retain logs
# }

# Translation
# ------------
# List of apps whose translatable strings should be excluded from this app's translations.
# ignore_translatable_strings_from = []


# Installation
# ------------
before_install = "pathology_lab.setup.install.before_install"
after_install = "pathology_lab.setup.install.after_install"
before_migrate = "pathology_lab.setup.install.before_migrate"
after_migrate = "pathology_lab.setup.install.after_migrate"

# Website catalogue (consumed by the TanStack Start app in frontend/)
# -------------------------------------------------------------------
# Patient report PDF ("Lab Report" print format of Diagnostic Report)
jinja = {"methods": ["pathology_lab.services.report_print.pathology_lab_report"]}

fixtures = [
	{"dt": "Role", "filters": [["name", "in", ["Lab Staff", "Lab Website"]]]},
	{"dt": "Custom Field", "filters": [["module", "=", "Pathology Lab"]]},
]

_clear_catalog = "pathology_lab.services.catalog.clear_cache"
doc_events = {
	doctype: {"on_update": _clear_catalog, "on_trash": _clear_catalog}
	for doctype in (
		"Observation Template",  # tests, and packages (pl_is_package)
		"Medical Department",  # website categories
		"Diagnosis",  # website conditions / search keywords
		"Website Settings",  # lab contact, pricing and booking settings
		"Practitioner Schedule",  # collection time slots
	)
}
# Website bookings are Sales Orders carrying pl_* fields.
doc_events["Sales Order"] = {"before_validate": "pathology_lab.services.booking.validate_sales_order"}
# Billing done straight in the ERP (invoice, payment) updates the booking's Paid/Unpaid too.
# The invoice also gets the booking's patient, so healthcare creates its Sample Collection on submit.
doc_events["Sales Invoice"] = {
	"before_validate": "pathology_lab.services.billing.set_invoice_patient",
	"on_submit": "pathology_lab.services.billing.on_invoice_change",
	"on_cancel": "pathology_lab.services.billing.on_invoice_change",
}
doc_events["Payment Entry"] = {
	"on_submit": "pathology_lab.services.billing.on_payment_change",
	"on_cancel": "pathology_lab.services.billing.on_payment_change",
}
# Healthcare's lab documents for a paid booking: tag them with the booking, and move the booking
# to Collected once the sample is in and to Completed once its Diagnostic Report is approved.
doc_events["Sample Collection"] = {
	"before_insert": "pathology_lab.services.lab.set_booking",
	"on_update": "pathology_lab.services.lab.on_lab_change",
	"on_submit": "pathology_lab.services.lab.on_lab_change",
}
doc_events["Diagnostic Report"] = {"before_insert": "pathology_lab.services.lab.set_booking"}
doc_events["Observation"] = {
	"after_insert": "pathology_lab.services.lab.on_lab_change",
	"on_update": "pathology_lab.services.lab.on_lab_change",
	"on_submit": "pathology_lab.services.lab.on_lab_change",
}
