"""Front desk RPC tests. Needs the demo catalogue: bench --site <site> execute pathology_lab.setup.demo.seed"""

import frappe
from frappe.tests.utils import FrappeTestCase
from frappe.utils import add_days, getdate, today

from pathology_lab.api import booking, catalog, desk
from pathology_lab.services import catalog as svc


class TestSlotsByDay(FrappeTestCase):
	def test_matches_slots_for_date(self):
		svc.clear_cache()
		settings = catalog.get_catalog()["settings"]
		self.assertEqual(set(settings["slotsByDay"]), set(svc.WEEKDAYS))
		for i in range(1, 8):
			day = add_days(today(), i)
			weekday = svc.WEEKDAYS[getdate(day).weekday()]
			self.assertEqual([s["label"] for s in settings["slotsByDay"][weekday]], svc.slots_for_date(day))


class TestDeskHelpers(FrappeTestCase):
	def test_slot_sort_key(self):
		self.assertLess(desk.slot_sort_key("6:30 – 8:00 AM"), desk.slot_sort_key("11:30 AM – 1:00 PM"))
		self.assertLess(desk.slot_sort_key("11:30 AM – 1:00 PM"), desk.slot_sort_key("2:00 – 3:00 PM"))
		self.assertEqual(desk.slot_sort_key("12:00 – 1:00 PM"), 12 * 60)

	def test_transitions(self):
		desk.check_transition("Requested", "Collected")  # walk-in: skip ahead
		desk.check_transition("Confirmed", "Cancelled")
		self.assertRaises(frappe.ValidationError, desk.check_transition, "Collected", "Confirmed")
		self.assertRaises(frappe.ValidationError, desk.check_transition, "Completed", "Cancelled")
		self.assertRaises(frappe.ValidationError, desk.check_transition, "Cancelled", "Requested")
		self.assertRaises(frappe.ValidationError, desk.check_transition, "Requested", "Lost")


class TestDesk(FrappeTestCase):
	def setUp(self):
		svc.clear_cache()
		cat = catalog.get_catalog()
		if not cat["tests"]:
			self.skipTest("demo catalogue not seeded")
		self.day = add_days(today(), 1)
		weekday = svc.WEEKDAYS[getdate(self.day).weekday()]
		slots = cat["settings"]["slotsByDay"][weekday]
		if not slots:
			self.skipTest("no visit slots tomorrow")
		self.res = frappe.call(
			booking.create_booking,
			mobile="9811122233",
			items=["cbc"],
			collection_date=self.day,
			slot=slots[0]["label"],
			patient_name="Desk Patient",
		)

	def tearDown(self):
		frappe.set_user("Administrator")

	def test_requires_staff_role(self):
		user = "pathology-lab-test-nostaff@example.com"
		if not frappe.db.exists("User", user):
			frappe.get_doc({"doctype": "User", "email": user, "first_name": "No Staff", "send_welcome_email": 0}).insert(ignore_permissions=True)
		frappe.set_user(user)
		self.assertRaises(frappe.PermissionError, desk.list_bookings)
		self.assertRaises(frappe.PermissionError, desk.update_booking, self.res["bookingId"], "Confirmed")

	def test_list_filters_by_date_and_status(self):
		out = desk.list_bookings(date=self.day)
		names = [b["name"] for b in out["bookings"]]
		self.assertIn(self.res["bookingId"], names)
		self.assertGreaterEqual(out["counts"]["Requested"], 1)
		row = next(b for b in out["bookings"] if b["name"] == self.res["bookingId"])
		self.assertEqual(row["patientName"], "Desk Patient")
		self.assertEqual(row["reportsTotal"], 1)
		self.assertNotIn(self.res["bookingId"], [b["name"] for b in desk.list_bookings(date=self.day, status="Completed")["bookings"]])
		self.assertNotIn(self.res["bookingId"], [b["name"] for b in desk.list_bookings(date=today())["bookings"]])
		# search ignores the date
		self.assertIn(self.res["bookingId"], [b["name"] for b in desk.list_bookings(date=today(), q=self.res["bookingId"])["bookings"]])

	def test_status_and_payment_updates(self):
		name = self.res["bookingId"]
		desk.update_booking(name, status="Collected", payment_status="Paid")
		so = frappe.db.get_value("Sales Order", name, ["pl_status", "pl_payment_status"], as_dict=True)
		self.assertEqual((so.pl_status, so.pl_payment_status), ("Collected", "Paid"))
		self.assertRaises(frappe.ValidationError, desk.update_booking, name, status="Confirmed")
		self.assertRaises(frappe.ValidationError, desk.update_booking, name, payment_status="Maybe")
		desk.update_booking(name, payment_status="Unpaid")
		self.assertEqual(frappe.db.get_value("Sales Order", name, "pl_payment_status"), "Unpaid")
