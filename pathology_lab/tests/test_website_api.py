"""Website RPC tests. Needs the demo catalogue: bench --site <site> execute pathology_lab.setup.demo.seed"""

import frappe
from frappe.tests.utils import FrappeTestCase
from frappe.utils import add_days

from pathology_lab.api import admin, booking, catalog, reports
from pathology_lab.api import desk
from pathology_lab.services import catalog as svc
from pathology_lab.services.booking import is_booking, lab_today
from pathology_lab.services.staff import STAFF_ROLE, WEBSITE_ROLE


def today():
	# Visit days are counted in the lab's time zone, like the website does.
	return str(lab_today())


def _t(id, cat, price, mrp, fast=0, sample="Blood", cond=()):
	return {"id": id, "name": id.upper(), "aka": "", "code": id, "cat": cat, "price": price, "mrp": mrp, "fast": fast, "sample": sample, "cond": list(cond)}


class TestSearch(FrappeTestCase):
	TESTS = [
		_t("a", "Blood", 500, 800, cond=["fever"]),
		_t("b", "Blood", 200, 250, fast=10),
		_t("c", "Kidney", 1200, 2400, sample="Urine", cond=["fever", "kidney"]),
	]

	def test_query_matches_every_word(self):
		self.assertEqual([t["id"] for t in svc.search(self.TESTS, q="fever")["results"]], ["a", "c"])
		self.assertEqual(svc.search(self.TESTS, q="fever kidney")["total"], 1)

	def test_filters_and_counts(self):
		r = svc.search(self.TESTS, category="Blood", fasting="no", max_price=1000)
		self.assertEqual([t["id"] for t in r["results"]], ["a"])
		# counts ignore the category filter so the sidebar can show alternatives
		self.assertEqual(svc.search(self.TESTS, category="Blood")["categoryCounts"], {"All": 3, "Blood": 2, "Kidney": 1})
		self.assertEqual(svc.search(self.TESTS, sample="Urine")["total"], 1)

	def test_sorts(self):
		ids = lambda s: [t["id"] for t in svc.search(self.TESTS, sort=s)["results"]]
		self.assertEqual(ids("price-asc"), ["b", "a", "c"])
		self.assertEqual(ids("price-desc"), ["c", "a", "b"])
		self.assertEqual(ids("discount"), ["c", "a", "b"])


class TestCatalog(FrappeTestCase):
	def setUp(self):
		svc.clear_cache()
		self.catalog = catalog.get_catalog()
		if not self.catalog["tests"]:
			self.skipTest("demo catalogue not seeded")

	def test_package_rollup(self):
		tests = {t["id"]: t for t in self.catalog["tests"]}
		pkg = next(p for p in self.catalog["packages"] if p["id"] == "pkg-basic")
		self.assertEqual(pkg["mrp"], sum(tests[t]["mrp"] for t in pkg["tests"]))
		self.assertEqual(pkg["fast"], max(tests[t]["fast"] for t in pkg["tests"]))

	def test_unlisted_tests_are_hidden(self):
		name = frappe.db.get_value("Observation Template", {"pl_slug": "esr"})
		frappe.db.set_value("Observation Template", name, "pl_web_listed", 0)
		svc.clear_cache()
		self.assertNotIn("esr", [t["id"] for t in catalog.get_catalog()["tests"]])

	def test_packages_are_package_templates(self):
		ids = {p["id"] for p in self.catalog["packages"]}
		self.assertIn("pkg-basic", ids)
		# packages are not listed as individual tests
		self.assertFalse(ids & {t["id"] for t in self.catalog["tests"]})

	def test_categories_and_conditions_come_from_healthcare(self):
		cbc = next(t for t in self.catalog["tests"] if t["id"] == "cbc")
		dept = frappe.db.get_value("Observation Template", {"pl_slug": "cbc"}, "medical_department")
		self.assertEqual(cbc["cat"], frappe.db.get_value("Medical Department", dept, "pl_web_label") or dept)
		self.assertIn("fever", cbc["cond"])
		self.assertIn("fever", [c["k"] for c in self.catalog["conditions"]])

	def test_slot_labels(self):
		self.assertEqual(svc.slot_label("06:30:00", "08:00:00"), "6:30 – 8:00 AM")
		self.assertEqual(svc.slot_label("11:30:00", "13:00:00"), "11:30 AM – 1:00 PM")
		self.assertTrue(self.catalog["settings"]["slots"])

	def test_get_test_unknown(self):
		self.assertRaises(frappe.DoesNotExistError, catalog.get_test, "nope")


class TestBooking(FrappeTestCase):
	def setUp(self):
		svc.clear_cache()
		self.settings = catalog.get_catalog()["settings"]
		if not catalog.get_catalog()["tests"]:
			self.skipTest("demo catalogue not seeded")

	def book(self, items, **kw):
		args = dict(
			mobile="9812345678",
			items=items,
			collection_date=add_days(today(), 1),
			slot=self.settings["slots"][0]["label"],
			patient_name="Test Patient",
		)
		args.update(kw)
		# frappe.call drops unknown args exactly like an HTTP request does
		return frappe.call(booking.create_booking, **args)

	def test_totals_come_from_frappe_prices(self):
		cbc = next(t for t in catalog.get_catalog()["tests"] if t["id"] == "cbc")
		# unknown client fields (incl. the old home-collection ones) are ignored
		res = self.book(["cbc"], price=1, mode="home", address="House 1")
		self.assertEqual(res["subtotal"], cbc["price"])
		# lab visit only: no collection fee or visit mode in the response
		self.assertNotIn("collectionFee", res)
		self.assertNotIn("mode", res)
		self.assertEqual(res["total"], cbc["price"])
		so = frappe.get_doc("Sales Order", res["bookingId"])
		self.assertEqual(so.pl_source, "Website")
		self.assertEqual(so.pl_mobile, "9812345678")
		self.assertEqual(so.pl_payment_method, "Cash")
		# lab visit only: every row is a booked test or package
		self.assertTrue(all(r.pl_observation_template for r in so.items))

	def test_website_user_can_book(self):
		"""Regression: the Lab Website role has no Customer / Sales Order permission."""
		from pathology_lab.setup.install import ensure_roles

		ensure_roles()
		user = "pathology-lab-test-website@example.com"
		if not frappe.db.exists("User", user):
			frappe.get_doc(
				{"doctype": "User", "email": user, "first_name": "Website", "send_welcome_email": 0, "roles": [{"role": WEBSITE_ROLE}]}
			).insert(ignore_permissions=True)
		frappe.set_user(user)
		try:
			res = self.book(["pkg-diab", "cbc"], mobile="9800011122", patient_name="Web Patient")
		finally:
			frappe.set_user("Administrator")
		self.assertTrue(frappe.db.exists("Sales Order", res["bookingId"]))
		self.assertEqual(res["itemCount"], 2)
		self.assertTrue(frappe.db.get_value("Sales Order", res["bookingId"], "pl_patient"))

	def test_booking_creates_and_reuses_patient(self):
		mobile = "9800033344"
		first = self.book(["cbc"], mobile=mobile, patient_name="Sita Sharma", gender="F")
		patient = frappe.db.get_value("Sales Order", first["bookingId"], "pl_patient")
		self.assertTrue(patient)
		p = frappe.db.get_value("Patient", patient, ["first_name", "last_name", "sex", "mobile", "customer"], as_dict=True)
		self.assertEqual((p.first_name, p.last_name, p.sex, p.mobile), ("Sita", "Sharma", "Female", mobile))
		self.assertEqual(p.customer, frappe.db.get_value("Sales Order", first["bookingId"], "customer"))
		# same person again -> same Patient; family member on the same mobile -> new Patient, same Customer
		again = self.book(["tsh"], mobile=mobile, patient_name="sita sharma", gender="F")
		self.assertEqual(frappe.db.get_value("Sales Order", again["bookingId"], "pl_patient"), patient)
		other = self.book(["tsh"], mobile=mobile, patient_name="Ram Sharma", gender="M")
		other_patient = frappe.db.get_value("Sales Order", other["bookingId"], "pl_patient")
		self.assertNotEqual(other_patient, patient)
		self.assertEqual(frappe.db.get_value("Patient", other_patient, "customer"), p.customer)

	def test_package_is_one_package_template_row(self):
		res = self.book(["pkg-diab"])
		so = frappe.get_doc("Sales Order", res["bookingId"])
		self.assertEqual(len(so.items), 1)
		tpl = frappe.db.get_value("Observation Template", so.items[0].pl_observation_template, ["pl_is_package", "has_component", "item"], as_dict=True)
		self.assertEqual((tpl.pl_is_package, tpl.has_component, tpl.item), (1, 1, so.items[0].item_code))

	def test_slot_must_exist_for_that_weekday(self):
		from pathology_lab.services.catalog import WEEKDAYS, collection_schedule

		day = add_days(today(), 1)
		weekday = WEEKDAYS[frappe.utils.getdate(day).weekday()]
		schedule = frappe.get_doc("Practitioner Schedule", collection_schedule())
		original = [r.as_dict() for r in schedule.time_slots]
		schedule.set("time_slots", [r for r in original if r["day"] != weekday])
		schedule.save()
		try:
			self.assertRaises(frappe.ValidationError, self.book, ["cbc"], collection_date=day)
		finally:
			schedule.reload()
			schedule.set("time_slots", [{k: r[k] for k in ("day", "from_time", "to_time", "pl_good_for_fasting")} for r in original])
			schedule.save()

	def test_rejects_bad_input(self):
		self.assertRaises(frappe.ValidationError, self.book, ["cbc"], mobile="12345")
		self.assertRaises(frappe.ValidationError, self.book, ["does-not-exist"])
		self.assertRaises(frappe.ValidationError, self.book, ["cbc"], collection_date=today())
		self.assertRaises(frappe.ValidationError, self.book, ["cbc"], payment="bitcoin")

	def test_report_lookup_needs_matching_mobile(self):
		res = self.book(["cbc", "pkg-diab"])
		self.assertRaises(frappe.AuthenticationError, reports.lookup, "9800000000", res["bookingId"])
		out = reports.lookup("+977 9812345678", res["bookingId"])
		self.assertEqual(out["bookingId"], res["bookingId"])
		self.assertTrue(out["reports"])
		self.assertFalse(any(r["ready"] for r in out["reports"]))

	def test_pending_report_cannot_be_downloaded(self):
		res = self.book(["cbc"])
		self.assertRaises(frappe.PermissionError, reports.download, "9812345678", res["bookingId"], "LT-NOPE")


class TestAdmin(FrappeTestCase):
	def tearDown(self):
		frappe.set_user("Administrator")

	def test_requires_staff_role(self):
		user = "pathology-lab-test-nostaff@example.com"
		if not frappe.db.exists("User", user):
			frappe.get_doc({"doctype": "User", "email": user, "first_name": "No Staff", "send_welcome_email": 0}).insert(ignore_permissions=True)
		frappe.set_user(user)
		self.assertRaises(frappe.PermissionError, admin.list_pricing)
		self.assertRaises(frappe.PermissionError, admin.update_pricing, [{"name": "x", "price": 1}])

	def test_price_cannot_exceed_mrp(self):
		name = frappe.db.get_value("Observation Template", {"pl_slug": "cbc"})
		if not name:
			self.skipTest("demo catalogue not seeded")
		self.assertRaises(frappe.ValidationError, admin.update_pricing, [{"name": name, "price": 5000, "mrp": 800}])

	def test_staff_can_change_price_and_item_price_follows(self):
		"""The Item Price follows the offer price, and staff must be allowed to write it."""
		name = frappe.db.get_value("Observation Template", {"pl_slug": "tsh"})
		if not name:
			self.skipTest("demo catalogue not seeded")
		user = "pathology-lab-test-staff@example.com"
		if not frappe.db.exists("User", user):
			frappe.get_doc({"doctype": "User", "email": user, "first_name": "Staff", "send_welcome_email": 0, "roles": [{"role": STAFF_ROLE}]}).insert(ignore_permissions=True)
		original = frappe.db.get_value("Observation Template", name, "rate")
		item_name = frappe.db.get_value("Item", frappe.db.get_value("Observation Template", name, "item"), "item_name")
		frappe.set_user(user)
		for price in (original + 10, original + 20):  # twice: insert, then update of Item Price
			admin.update_pricing([{"name": name, "price": price}])
		frappe.set_user("Administrator")
		item = frappe.db.get_value("Observation Template", name, "item")
		self.assertEqual(frappe.db.get_value("Observation Template", name, "rate"), original + 20)
		self.assertIn(original + 20, frappe.get_all("Item Price", filters={"item_code": item}, pluck="price_list_rate"))
		self.assertEqual(frappe.db.get_value("Item", item, "item_name"), item_name, "the Item keeps its name")
		svc.clear_cache()
		self.assertEqual(next(t for t in catalog.get_catalog()["tests"] if t["id"] == "tsh")["price"], original + 20)


class TestDeskFlow(FrappeTestCase):
	"""Front desk buttons and the ERP documents behind them."""

	def setUp(self):
		svc.clear_cache()
		settings = catalog.get_catalog()["settings"]
		if not frappe.db.get_value("Observation Template", {"pl_slug": "cbc"}):
			self.skipTest("demo catalogue not seeded")
		res = frappe.call(
			booking.create_booking,
			mobile="9812345678",
			items=["cbc"],
			collection_date=add_days(today(), 1),
			slot=settings["slots"][0]["label"],
			patient_name="Desk Flow Patient",
		)
		self.name = res["bookingId"]

	def status(self):
		return frappe.db.get_value("Sales Order", self.name, ["pl_status", "docstatus"])

	def test_plain_sales_orders_are_not_bookings(self):
		self.assertTrue(is_booking(self.name))
		self.assertFalse(is_booking({"pl_source": None, "pl_mobile": None}))

	def test_sample_collected_needs_payment_first(self):
		self.assertRaises(frappe.ValidationError, desk.update_booking, self.name, status="Collected")
		self.assertEqual(self.status(), ("Requested", 0))

	def test_paid_booking_goes_through_sample_collection_to_diagnostic_report(self):
		from healthcare.healthcare.doctype.observation.observation import set_observation_status
		from healthcare.healthcare.doctype.sample_collection.sample_collection import insert_observation

		from pathology_lab.services import lab

		paid = desk.update_booking(self.name, payment_status="Paid", payment_method="Cash")
		invoice = frappe.get_doc("Sales Invoice", paid["invoice"])
		self.assertEqual(invoice.patient, frappe.db.get_value("Sales Order", self.name, "pl_patient"))

		# Paying makes healthcare create the Sample Collection and Diagnostic Report, tagged with the booking.
		sc = lab.sample_collection_for(self.name)
		self.assertTrue(sc, "Sample Collection made from the paid invoice")
		self.assertTrue(lab.diagnostic_report_for(self.name))
		self.assertEqual(paid["sampleCollection"], sc.name)
		self.assertEqual(lab.progress(self.name)[0]["state"], "awaiting")
		self.assertEqual(reports.lookup("9812345678", self.name)["reports"][0]["state"], "awaiting")

		self.assertEqual(desk.update_booking(self.name, status="Collected")["status"], "Collected")

		# The lab presses Collect (healthcare runs this in the background), enters the result and approves it.
		rows = frappe.get_all(
			"Observation Sample Collection",
			filters={"parent": sc.name},
			fields=["name", "observation_template", "status", "component_observation_parent", "reference_child", "idx"],
		)
		insert_observation(frappe.as_json(rows), sc.name)
		self.assertEqual(lab.progress(self.name)[0]["state"], "processing")
		self.assertEqual(reports.lookup("9812345678", self.name)["reports"][0]["state"], "processing")
		self.assertRaises(frappe.PermissionError, reports._released, self.name, lab.diagnostic_report_for(self.name).name)

		for obs in frappe.get_all("Observation", filters={"sales_invoice": invoice.name, "has_component": 0}, pluck="name"):
			frappe.db.set_value("Observation", obs, "result_data", "12")
			set_observation_status(obs, "Approved")

		self.assertEqual(lab.diagnostic_report_for(self.name).status, "Approved")
		self.assertEqual(self.status()[0], "Completed")
		looked_up = reports.lookup("9812345678", self.name)
		self.assertTrue(looked_up["reportReady"])
		self.assertEqual(looked_up["reports"][0]["state"], "ready")
		self.assertEqual(reports._released(self.name, looked_up["reports"][0]["id"])[0], "Diagnostic Report")

	def test_paying_a_requested_booking_confirms_it(self):
		out = desk.update_booking(self.name, payment_status="Paid", payment_method="Cash")
		self.assertEqual(out["status"], "Confirmed")
		self.assertTrue(out["invoice"])
		self.assertEqual(desk.update_booking(self.name, payment_status="Unpaid")["paymentStatus"], "Unpaid")
