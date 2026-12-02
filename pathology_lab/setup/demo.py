"""Seed the website catalogue from the Pathology Lab design.

    bench --site <site> execute pathology_lab.setup.demo.seed

Idempotent: existing records (matched by slug / name) are updated, not duplicated.
"""

import frappe

CATEGORIES = ["Blood", "Diabetes", "Thyroid", "Heart", "Liver", "Kidney", "Vitamins", "Infection", "Hormones", "Urine"]

# Website categories are Medical Departments (name -> website label via pl_web_label).
# Each category gets its own department so the website filter stays one-to-one.
DEPARTMENTS = {
	"Blood": "Haematology",
	"Diabetes": "Diabetology",
	"Thyroid": "Thyroid Lab",
	"Heart": "Cardiac Lab",
	"Liver": "Hepatic Lab",
	"Kidney": "Renal Lab",
	"Vitamins": "Vitamin Lab",
	"Infection": "Serology",
	"Hormones": "Endocrinology Lab",
	"Urine": "Clinical Pathology",
}

# Conditions are Diagnoses: key -> pl_key, label -> Diagnosis name, chip -> pl_show_on_home
CONDITIONS = [
	("diabetes", "Diabetes", 1),
	("thyroid", "Thyroid", 1),
	("fever", "Fever", 1),
	("heart", "Heart health", 1),
	("fatigue", "Tiredness", 1),
	("vitamin", "Vitamin deficiency", 1),
	("kidney", "Kidney", 1),
	("liver", "Liver", 1),
	("anemia", "Anemia", 1),
	("joint pain", "Joint pain", 1),
	# keywords that appear on tests but are not home-page chips
	("infection", "Infection", 0),
	("inflammation", "Inflammation", 0),
	("sugar", "Blood sugar", 0),
	("weight", "Weight change", 0),
	("hair fall", "Hair fall", 0),
	("cholesterol", "Cholesterol", 0),
	("bp", "Blood pressure", 0),
	("jaundice", "Jaundice", 0),
	("alcohol", "Alcohol", 0),
	("swelling", "Swelling", 0),
	("bone", "Bone health", 0),
	("numbness", "Numbness", 0),
	("dengue", "Dengue", 0),
	("typhoid", "Typhoid", 0),
	("uti", "Urinary infection", 0),
	("gout", "Gout", 0),
	("hormone", "Hormones", 0),
]

# slug, code, name, aka, cat, sample, fasting hrs, report time, params, mrp, price, conditions, about
TESTS = [
	("cbc", "HEM001", "Complete Blood Count (CBC)", "Hemogram", "Blood", "Blood", 0, "same day", 24, 800, 550, ["fever", "anemia", "infection", "fatigue"], "Counts red cells, white cells and platelets, and measures hemoglobin. Usually the first test for fever, weakness or a suspected infection."),
	("esr", "HEM004", "ESR", "Erythrocyte Sedimentation Rate", "Blood", "Blood", 0, "same day", 1, 300, 200, ["fever", "inflammation", "joint pain"], "Shows whether there is inflammation somewhere in the body. Often ordered with CBC."),
	("hba1c", "DIA003", "HbA1c", "Glycated Hemoglobin", "Diabetes", "Blood", 0, "same day", 1, 1400, 1050, ["diabetes", "sugar"], "Your average blood sugar over the last two to three months. Used to diagnose diabetes and to check how well it is controlled."),
	("fbs", "DIA001", "Fasting Blood Sugar", "FBS, Glucose fasting", "Diabetes", "Blood", 10, "4 hours", 1, 250, 180, ["diabetes", "sugar"], "Blood glucose level after an overnight fast. A basic screening test for diabetes."),
	("ppbs", "DIA002", "Post Prandial Blood Sugar", "PPBS", "Diabetes", "Blood", 0, "4 hours", 1, 250, 180, ["diabetes", "sugar"], "Blood glucose measured two hours after a meal. Shows how your body handles sugar after eating."),
	("tft", "THY001", "Thyroid Profile (T3, T4, TSH)", "TFT", "Thyroid", "Blood", 0, "next day", 3, 1500, 1100, ["thyroid", "weight", "fatigue", "hair fall"], "Measures thyroid hormones T3 and T4 and the controlling hormone TSH. Checks for an under- or over-active thyroid."),
	("tsh", "THY002", "TSH", "Thyroid Stimulating Hormone", "Thyroid", "Blood", 0, "same day", 1, 700, 500, ["thyroid"], "A single screening marker for thyroid function, also used to monitor thyroid medicine."),
	("lipid", "CAR001", "Lipid Profile", "Cholesterol test", "Heart", "Blood", 12, "same day", 8, 1600, 1150, ["heart", "cholesterol", "bp"], "Total cholesterol, HDL, LDL and triglycerides. Used to assess heart and stroke risk."),
	("lft", "LIV001", "Liver Function Test (LFT)", "Hepatic panel", "Liver", "Blood", 8, "same day", 11, 1800, 1300, ["liver", "jaundice", "alcohol"], "Enzymes, proteins and bilirubin that show how well the liver is working."),
	("kft", "REN001", "Kidney Function Test (KFT)", "RFT, Renal profile", "Kidney", "Blood", 0, "same day", 8, 1700, 1250, ["kidney", "bp", "swelling", "diabetes"], "Urea, creatinine and electrolytes. Checks how well the kidneys filter the blood."),
	("vitd", "VIT001", "Vitamin D (25-OH)", "Vit D3", "Vitamins", "Blood", 0, "next day", 1, 3500, 2400, ["vitamin", "bone", "fatigue"], "The main stored form of vitamin D. Low levels are linked to bone pain, weakness and tiredness."),
	("b12", "VIT002", "Vitamin B12", "Cobalamin", "Vitamins", "Blood", 0, "next day", 1, 2200, 1600, ["vitamin", "fatigue", "anemia", "numbness"], "B12 is needed for nerves and red blood cells. Low levels cause tiredness and tingling."),
	("dengue", "INF004", "Dengue NS1 Antigen", "Dengue test", "Infection", "Blood", 0, "6 hours", 1, 1500, 1200, ["fever", "dengue"], "Detects dengue virus in the first days of fever."),
	("widal", "INF002", "Widal Test", "Typhoid test", "Infection", "Blood", 0, "same day", 4, 400, 300, ["fever", "typhoid"], "Antibody test used alongside symptoms to check for typhoid fever."),
	("urine", "URI001", "Urine Routine & Microscopy", "Urine RE/ME", "Urine", "Urine", 0, "same day", 18, 300, 200, ["infection", "kidney", "uti", "diabetes"], "Physical, chemical and microscopic exam of urine. Screens for infection, kidney issues and sugar."),
	("uric", "REN004", "Uric Acid", "Serum urate", "Kidney", "Blood", 0, "same day", 1, 350, 250, ["joint pain", "gout", "kidney"], "High uric acid can cause gout and joint pain."),
	("iron", "HEM010", "Iron Studies", "Iron, TIBC, Ferritin", "Blood", "Blood", 0, "next day", 4, 1800, 1350, ["anemia", "fatigue", "hair fall"], "Measures iron and iron stores. Used to find the cause of anemia."),
	("testo", "HOR003", "Testosterone, Total", "Serum testosterone", "Hormones", "Blood", 0, "next day", 1, 2000, 1500, ["hormone", "fatigue"], "Main male sex hormone. Checked for low energy, fertility and hormone concerns."),
]

# slug, name, price, for who, test slugs
PACKAGES = [
	("pkg-basic", "Basic Wellness", 3499, "A yearly check-up for adults.", ["cbc", "fbs", "lipid", "lft", "kft", "urine"]),
	("pkg-diab", "Diabetes Care", 2999, "For people living with diabetes or at risk of it.", ["hba1c", "fbs", "ppbs", "kft", "lipid", "urine"]),
	("pkg-women", "Thyroid & Women’s Health", 5499, "Covers common causes of tiredness, weight change and hair fall.", ["tft", "cbc", "iron", "vitd", "b12"]),
	("pkg-senior", "Senior Full Body", 7999, "A thorough panel for people over 60.", ["cbc", "esr", "hba1c", "fbs", "lipid", "lft", "kft", "tft", "vitd", "b12", "uric", "urine"]),
]


# Tests reported as several results. A part is another test's slug (that test is reused) or a result of
# its own: (name, abbr, unit, normal from, normal to). Ranges are typical adult ones: review them in the ERP.
COMPONENTS = {
	"tft": [
		("Total T3", "T3", "ng / dl", 80, 200),
		("Total T4", "T4", "ug / dl", 5.1, 14.1),
		"tsh",
	],
}
TSH_RANGE = ("ulU / ml", 0.4, 4.0)  # TSH is also sold alone; give it the unit and range it lacks


def _upsert(doctype, name, values):
	if frappe.db.exists(doctype, name):
		doc = frappe.get_doc(doctype, name)
		doc.update(values)
		doc.save(ignore_permissions=True)
	else:
		doc = frappe.get_doc({"doctype": doctype, **values}).insert(ignore_permissions=True)
	return doc


def _sample_uom():
	"""Lab Test Sample.sample_uom links to Lab Test UOM (healthcare), not UOM."""
	if not frappe.db.exists("Lab Test UOM", "mL"):
		frappe.get_doc({"doctype": "Lab Test UOM", "lab_test_uom": "mL", "uom_description": "Millilitre"}).insert(ignore_permissions=True)
	return "mL"


def _department(cat):
	return DEPARTMENTS[cat]


def _lab_uom(uom):
	if uom and not frappe.db.exists("Lab Test UOM", uom):
		frappe.get_doc({"doctype": "Lab Test UOM", "lab_test_uom": uom, "uom_description": uom}).insert(ignore_permissions=True)
	return uom


def _normal_range(unit, low, high):
	return [
		{
			"applies_to": "All",
			"age": "All",
			"permitted_data_type": "Quantity",
			"normal_from": low,
			"normal_to": high,
			"reference_text": f"{low} - {high} {unit}",
		}
	]


def _set_range(template, unit, low, high):
	"""Unit and normal range on a single result, unless the lab has already set a range."""
	doc = frappe.get_doc("Observation Template", template)
	if doc.observation_reference_range or doc.has_component:
		return
	doc.permitted_unit = _lab_uom(unit)
	doc.set("observation_reference_range", _normal_range(unit, low, high))
	doc.flags.ignore_mandatory = True
	doc.save(ignore_permissions=True)


def split_into_components(template: str, parts, slug_to_template: dict | None = None) -> bool:
	"""Make `template` report one result per part. Leaves a template that already has components alone.
	Only bookings invoiced afterwards get the separate results. Returns True if it changed."""
	doc = frappe.get_doc("Observation Template", template)
	if doc.has_component or doc.observation_component:
		return False
	components = []
	for part in parts:
		if isinstance(part, str):  # another test, by slug
			name = (slug_to_template or {}).get(part) or frappe.db.get_value("Observation Template", {"pl_slug": part})
			if not name:
				continue
		else:
			name, abbr, unit, low, high = part
			if not frappe.db.exists("Observation Template", name):
				leaf = frappe.get_doc(
					{
						"doctype": "Observation Template",
						"observation": name,
						"observation_category": "Laboratory",
						"abbr": abbr if not frappe.db.exists("Observation Template", {"abbr": abbr}) else f"{doc.abbr}-{abbr}",
						"medical_department": doc.medical_department,
						"permitted_data_type": "Quantity",
						"permitted_unit": _lab_uom(unit),
						"sample_collection_required": 1,
						"sample": doc.sample,
						"is_billable": 0,
						"observation_reference_range": _normal_range(unit, low, high),
					}
				)
				leaf.flags.ignore_mandatory = True
				leaf.insert(ignore_permissions=True)
		components.append({"observation_template": name})
	if not components:
		return False
	doc.has_component = 1
	doc.permitted_unit = None
	doc.set("observation_reference_range", [])
	doc.set("observation_component", components)
	doc.flags.ignore_mandatory = True
	doc.save(ignore_permissions=True)
	return True


def split_compound_tests(slug_to_template: dict | None = None) -> None:
	"""Apply COMPONENTS, and give TSH its unit and range."""
	tsh = (slug_to_template or {}).get("tsh") or frappe.db.get_value("Observation Template", {"pl_slug": "tsh"})
	if tsh:
		_set_range(tsh, *TSH_RANGE)
	for slug, parts in COMPONENTS.items():
		template = (slug_to_template or {}).get(slug) or frappe.db.get_value("Observation Template", {"pl_slug": slug})
		if template:
			split_into_components(template, parts, slug_to_template)


def seed():
	from pathology_lab.setup.install import after_migrate, ensure_item_group

	after_migrate()  # roles, perms, Website Settings, lab-visit slots

	for i, cat in enumerate(CATEGORIES):
		dept = _department(cat)
		_upsert("Medical Department", dept, {"department": dept, "pl_web_label": cat, "pl_sort_order": i + 1})

	diagnosis_for_key = {}
	for i, (key, label, chip) in enumerate(CONDITIONS):
		name = frappe.db.get_value("Diagnosis", {"pl_key": key}) or label
		doc = _upsert("Diagnosis", name, {"diagnosis": name, "pl_key": key, "pl_show_on_home": chip, "pl_sort_order": i + 1})
		diagnosis_for_key[key] = doc.name

	uom = _sample_uom()
	for sample in ("Blood", "Urine"):
		if not frappe.db.exists("Lab Test Sample", sample):
			frappe.get_doc({"doctype": "Lab Test Sample", "sample": sample, "sample_uom": uom}).insert(ignore_permissions=True)

	group = ensure_item_group()

	def save_template(slug, name, values):
		"""Observation Template matched by slug or name. A new one gets its Item and Item Price from healthcare;
		an existing one keeps its Item, and its price is updated on that Item."""
		from pathology_lab.api.admin import set_item_price

		existing = frappe.db.get_value("Observation Template", {"pl_slug": slug}) or (
			name if frappe.db.exists("Observation Template", name) else None
		)
		rate = values.pop("rate")
		if existing:
			doc = frappe.get_doc("Observation Template", existing)
			doc.update(values)
			doc.flags.ignore_mandatory = True
			doc.save(ignore_permissions=True)
			if doc.rate != rate:
				doc.db_set("rate", rate)
				if doc.item:
					set_item_price(doc.item, rate)
		else:
			doc = frappe.get_doc({"doctype": "Observation Template", "rate": rate, **values})
			doc.flags.ignore_mandatory = True
			doc.insert(ignore_permissions=True)
		return doc.name

	slug_to_template = {}
	for i, (slug, code, name, aka, cat, sample, fast, tat, params, mrp, price, conds, about) in enumerate(TESTS):
		slug_to_template[slug] = save_template(
			slug,
			name,
			{
				"observation": name,
				"observation_category": "Laboratory",
				"abbr": code,
				"item_code": code,
				"item_group": group,
				"medical_department": _department(cat),
				"permitted_data_type": "Quantity",
				"sample_collection_required": 1,
				"is_billable": 1,
				"rate": price,
				"sample": sample,
				"sample_qty": 1,
				"pl_web_listed": 1,
				"pl_is_package": 0,
				"pl_slug": slug,
				"pl_aka": aka,
				"pl_mrp": mrp,
				"pl_fasting_hours": fast,
				"pl_report_time": tat,
				"pl_parameters": params,
				"pl_sort_order": i + 1,
				"pl_web_about": about,
				"pl_conditions": [{"diagnosis": diagnosis_for_key[c]} for c in conds],
			},
		)

	split_compound_tests(slug_to_template)

	# Packages are Observation Templates whose components are the tests; healthcare creates their Item.
	for i, (slug, name, price, for_who, tests) in enumerate(PACKAGES):
		save_template(
			slug,
			name,
			{
				"observation": name,
				"observation_category": "Laboratory",
				"item_code": slug.upper(),
				"item_group": group,
				"medical_department": _department("Blood"),
				"has_component": 1,
				"is_billable": 1,
				"rate": price,
				"pl_web_listed": 1,
				"pl_is_package": 1,
				"pl_slug": slug,
				"pl_for_who": for_who,
				"pl_sort_order": i + 1,
				"observation_component": [{"observation_template": slug_to_template[t]} for t in tests],
			},
		)

	frappe.db.commit()
	from pathology_lab.services.catalog import clear_cache

	clear_cache()
	print(f"Seeded {len(TESTS)} tests, {len(PACKAGES)} packages, {len(CONDITIONS)} conditions.")
