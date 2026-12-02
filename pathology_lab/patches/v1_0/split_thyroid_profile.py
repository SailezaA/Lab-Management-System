"""Report the Thyroid Profile as three results (Total T3, Total T4, TSH) instead of one.

Bookings invoiced before this keep their single result. Safe to run again.
"""

import frappe


def execute():
	if not frappe.db.exists("DocType", "Observation Template"):
		return
	from pathology_lab.setup.demo import split_compound_tests

	split_compound_tests()
