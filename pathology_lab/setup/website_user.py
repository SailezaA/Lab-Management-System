"""Create the integration user the website (frontend/) calls Frappe with.

    bench --site <site> execute pathology_lab.setup.website_user.create

Prints a fresh API key/secret for frontend/.env. Running it again rotates the secret.
"""

import frappe
from frappe.core.doctype.user.user import generate_keys

from pathology_lab.services.staff import WEBSITE_ROLE as ROLE

EMAIL = "website@lab.local"
NAME = "Lab Website"


def create(email: str = EMAIL):
	from pathology_lab.setup.install import ensure_roles

	ensure_roles()
	if not frappe.db.exists("User", email):
		frappe.get_doc(
			{
				"doctype": "User",
				"email": email,
				"first_name": NAME,
				"user_type": "System User",
				"send_welcome_email": 0,
				"roles": [{"role": ROLE}],
			}
		).insert(ignore_permissions=True)
	user = frappe.get_doc("User", email)
	# Keep this account narrow: the website role only.
	user.set("roles", [{"role": ROLE}])
	user.save(ignore_permissions=True)

	secret = generate_keys(email)["api_secret"]
	frappe.db.commit()
	print("Add these to frontend/.env (the secret is shown only once):")
	print(f"FRAPPE_API_KEY={user.api_key or frappe.db.get_value('User', email, 'api_key')}")
	print(f"FRAPPE_API_SECRET={secret}")
