# Pathology Lab Website: User & Staff Guide

This guide covers every feature of the Pathology Lab website: what patients see and do, how staff sign in and run the front desk, and how the owner or administrator manages tests, prices, opening hours and reports in the ERP (Frappe Desk).

> Text in **bold** is the exact wording you will see on screen.
> `code style` is a web address or a field name in the ERP.

---

## Contents

1. [How the system fits together](#1-how-the-system-fits-together)
2. [The website at a glance](#2-the-website-at-a-glance)
3. [For patients](#3-for-patients)
   - 3.1 [Finding tests](#31-finding-tests)
   - 3.2 [Comparing tests](#32-comparing-tests)
   - 3.3 [A test's own page](#33-a-tests-own-page)
   - 3.4 [Health packages](#34-health-packages)
   - 3.5 [The cart](#35-the-cart)
   - 3.6 [Booking a lab visit, step by step](#36-booking-a-lab-visit-step-by-step)
   - 3.7 [Downloading reports](#37-downloading-reports)
4. [For staff](#4-for-staff)
   - 4.1 [Getting staff access](#41-getting-staff-access)
   - 4.2 [Signing in and out](#42-signing-in-and-out)
   - 4.3 [Front desk: Lab visits (`/desk`)](#43-front-desk-lab-visits-desk)
   - 4.4 [Tests & prices (`/admin`)](#44-tests--prices-admin)
   - 4.5 [Releasing reports to patients](#45-releasing-reports-to-patients)
   - 4.6 [A typical day](#46-a-typical-day)
5. [For the owner / administrator (ERP)](#5-for-the-owner--administrator-erp)
6. [Troubleshooting & FAQ](#6-troubleshooting--faq)
7. [Known limitations to be aware of](#7-known-limitations-to-be-aware-of)
8. [Appendix A: Setup and running](#appendix-a-setup-and-running)
9. [Appendix B: Quick reference of rules and limits](#appendix-b-quick-reference-of-rules-and-limits)

---

## 1. How the system fits together

| Part | Who uses it | What it is for |
|---|---|---|
| **Public website** | Patients | Search tests, compare, view prices, book a lab visit, download reports |
| **Staff area** of the website (`/desk`, `/admin`) | Front-desk and lab staff | See the day's visits, update status and payment, change prices and what is listed |
| **ERP (Frappe Desk)** | Owner, administrator, lab staff | The master record of everything: tests, prices, packages, opening hours, time slots, bookings (Sales Orders), patients, lab results |

**The ERP is the only source of truth.** The website keeps no data of its own. Every test, price and booking lives in the ERP:

- A price change in the ERP, or in `/admin`, shows on the website within about a minute.
- A booking made on the website appears in the ERP straight away.

**Key words**

| Word | Meaning |
|---|---|
| **Test** | A single lab test (an *Observation Template* in the ERP) |
| **Package** | A bundle of tests sold at one price (an Observation Template ticked **Website package**, with the tests as its components) |
| **Offer price** | The price the patient pays (the template's *Rate*) |
| **Sample Collection** | The ERP document the lab collects the sample from. It is created automatically when the booking is paid. |
| **Observation** | One result (e.g. Creatinine). Created when the sample is collected; the lab enters and approves it. |
| **Diagnostic Report** | The patient's report for the booking. It becomes **Approved** once every result is approved, and patients download it as a PDF. |
| **MRP** | The list price, shown struck through next to the offer price |
| **Lab visit** | The patient comes to the lab to give the sample. **There is no home collection.** |
| **Booking ID** | The number of the Sales Order created for a booking, e.g. `SAL-ORD-2026-00001`. Patients need it, with their mobile number, to download reports. |
| **Fasting** | Hours without food needed before a test. 0 means no fasting. |

---

## 2. The website at a glance

### Pages

| Page | Address | Purpose |
|---|---|---|
| Home | `/` | Search, popular tests, packages, how it works |
| Find tests | `/tests` | Full test list with search, filters, sort, compare |
| Test page | `/tests/<slug>` (e.g. `/tests/cbc`) | Everything about one test |
| Packages | `/packages` | Health packages |
| Cart & booking | `/cart` | Review tests, pick a visit time, enter patient details |
| Reports | `/reports` | Patients download released reports |
| Staff sign in | `/login` | Staff only |
| Lab visits | `/desk` | Staff only: the front desk |
| Tests & prices | `/admin` | Staff only: the price manager |

The cart, booking, reports and staff pages are hidden from search engines. Each test page has its own title and description for Google, e.g. *"CBC · price & preparation · Pathology Lab"*.

### Header (top of every page)

**Utility bar.** The thin dark strip at the very top shows:

- **Open now · Closes 7 PM**, or **Closed · Opens 7 AM**. This is worked out from the opening hours in the ERP, in the lab's time zone, and is rechecked every minute.
- The lab's short address (on wide screens).
- **Directions**: opens Google Maps.
- **Call <phone>**: dials the lab on phones.
- **Staff area** (on wide screens): goes to **Lab visits**, via sign-in if needed.

**Navigation bar.** The frosted-glass bar stays at the top while you scroll and becomes slightly more solid once you scroll down. It contains:

- **The logo** (**Pathology Lab · Medical laboratory**), which goes to the home page.
- **Home**, **Find tests ▾**, **Packages** and **Reports**.
  - Hovering over **Find tests ▾** on a computer opens a large menu with three columns:
    - **By category**: every department with its number of tests.
    - **By condition**: e.g. Diabetes, Thyroid, Fever.
    - **Packages**: each package with its price, plus **See all N tests →**.
- **Search box** (**Search tests or conditions**). On computers it sits in the bar on every page. On phones and tablets, tap the 🔍 button and the search box opens across the whole bar; tap **Cancel** to close it.
  - **Keyboard shortcut:** press **/** anywhere on the page to jump to the search box.
  - As you type, suggestions appear under the box:
    - **Conditions**: "Tests for **Diabetes** · 6 tests", for example.
    - **Tests**: up to 5, each with its department, fasting need, sample type and price.
  - With the box empty, it shows **Popular conditions** and **Popular tests**.
  - Click a test to open its page. Press **Enter** to see all matching tests on `/tests`.
  - **Esc** closes the suggestions.
- **Book a lab visit** (shown as **Book visit** on medium screens). If the cart already has tests, it goes straight to choosing a visit time; otherwise it opens the test list.
- **Cart** button with a number badge. Clicking it opens a small cart panel:
  - Each item with its price and an **×** to remove it.
  - **You save** (when discounts are shown) and the **Subtotal**.
  - A **Checkout** button.
- **Menu** (phones and tablets only). Opens a panel with:
  - A search box.
  - Links: Home, Find tests, Packages, Reports, Cart, Staff area.
  - Condition chips.
  - **Book a lab visit**, **Call** and **Directions**.
  - The full address.

Menus close when you press **Esc**, click outside them, or move to another page.

### Footer

The footer has:

- The lab's description and opening hours.
- **Explore** links: all tests, the first four departments, packages, download reports.
- **Visit or call**: the address, the phone number and **Get directions**.
- *"Prices in NPR, inclusive of taxes"* and **Staff area**.

### Phones, tablets and computers

The site uses the full width of the screen and adapts to every size:

- **Computers (1040 px wide and up):** full navigation, search in the bar, and the large menu.
- **Narrower screens:** a compact bar with the 🔍 search button and the **Menu** button.
- **Phones:** cards stack into one column, and the cart label shrinks to an icon with the count.

All prices are shown as **Rs. 1,234**.

---

## 3. For patients

### 3.1 Finding tests

**From the home page**

- The large search box (**Try "thyroid", "HbA1c" or "fever"**) with a **Search** button.
- **Search by condition** chips. Each opens the tests for that condition.
- **Popular tests**: the most booked tests, each with an **Add** button and **View all tests →**.
- **Health packages from Rs. X**, with **Browse packages**.
- **How it works**:
  1. Book online.
  2. Visit the lab.
  3. Reports on your phone.
- **Already tested with us?**, with **Get my reports**.

**On the Find tests page (`/tests`)**

| Control | What it does |
|---|---|
| Search box | Searches names, other names (e.g. "HbA1c"), test codes, departments and conditions. **Every word you type must match**, so "thyroid women" finds tests matching both. **Clear** empties it. |
| Condition chips (under the header) | Show tests for that condition. Click again to remove. |
| **Category / organ** | Limit to one department. Each shows how many tests match. |
| **Price up to** slider | Moves in Rs. 100 steps. At the far right it reads **Any price**. |
| **Fasting** | **Any**, **No fasting** or **Fasting** |
| **Sample type** | E.g. Blood or Urine. This only appears when there is more than one sample type. |
| **Reset** | Clears category, price, fasting, sample and sort. The search text and view stay. |
| **Sort** | **Most relevant**, **Price: low to high**, **Price: high to low**, **Biggest discount** |
| **Cards / List** | Switch between large cards and a compact list |

Each test shows:

- Its department and name.
- Other names, and the number of parameters.
- Tags for fasting (e.g. **Fasting 10 hrs** or **No fasting**), sample type and report time.
- The price, the struck-through MRP and **% off**.
- An **Add** button, which changes to **In cart**.

**Sharing a search.** Every search and filter is saved in the page address. Copy the address to share exactly what you see, e.g. `/tests?cat=Thyroid&fast=no`.

If nothing matches, the page shows **No tests match these filters** and a **Clear search & filters** button.

### 3.2 Comparing tests

1. Tick **Compare** on up to **3** tests. Ticking a fourth replaces the oldest one.
2. A bar appears at the bottom: **Compare N of 3**.
   - It needs at least 2 tests; until then it reads **Pick one more**.
3. Press **Compare now**. A table opens side by side with:
   - Offer price, MRP and discount.
   - Sample, fasting and report time.
   - Parameters and department.
   - An **Add** button for each test.
4. Close the table with **Close**, **Esc** or a click outside it. **Clear** empties the comparison.

The comparison is forgotten when you leave the page.

### 3.3 A test's own page

Open any test to see:

- **The path at the top:** All tests / Department / Test name.
- **The name**, other names and the test code.
- **Facts:** Sample, Fasting (**N hours** or **Not needed**), Report in, Parameters.
- **About this test**, if the lab has written a description.
- **Before your test:** a yellow box when fasting is needed (*"Fast for N hours… Water is fine…"*) or a green box when it is not.
- **Often booked for:** conditions, each linking to related tests.
- **Price box** (it stays in view as you scroll), with:
  - The price, MRP and % off.
  - **Add to cart**, which changes to **In cart · tap to remove**.
  - **Go to cart · N**.
  - Notes: where the sample is taken, how reports are delivered, and that the price is confirmed by the lab.
- **Related tests:** up to 3, from the same department first and then tests sharing a condition.

### 3.4 Health packages

The `/packages` page lists each package as a card with:

- **Save X%**, the package name, **N tests · N parameters**.
- The price and the struck-through MRP. The MRP is the total of the included tests' MRPs.
- Who the package is for.
- Up to 6 included tests, then **+ N more tests**.
- The longest fasting time among its tests.
- An **Add** button.

The package with the biggest saving is marked **Best value** (when there is more than one package).

### 3.5 The cart

- The cart is remembered **on that device for 30 days**, even after the browser is closed. It holds up to 30 items.
- If a test is removed from the website, it disappears from the cart automatically.
- The prices in the cart are a guide. **The final price is always taken from the ERP when the booking is made.**

### 3.6 Booking a lab visit, step by step

Open the cart (**Cart → Checkout**, or **Book a lab visit**). Booking has three steps, shown at the top: **1 Review tests → 2 Visit time → 3 Patient & payment**.

- Go back with **← Back**, or click an earlier step.
- The **summary box** on the right always shows:
  - The number of items with their MRP total.
  - The **Discount**.
  - The **Total**.
  - Once chosen, the visit day and time.

**Step 1: Review tests**

- Check the list. Remove anything with **Remove**, or add more with **+ Add more tests**.
- Press **Choose visit time**.
- An empty cart shows **Your cart is empty** and a **Find tests** button.

**Step 2: Visit time**

- The lab's address is shown at the top (**Visit us at …**).
- **Pick a day.** You can book from **tomorrow** up to the number of days set by the lab (6 by default).
  - Days when the lab takes no visits show **Closed** and cannot be picked.
  - The first open day is selected for you.
- **Pick a time.** Only the time slots for that weekday are shown.
  - Slots suitable for fasting tests are labelled **Good for fasting tests**.
  - If any test needs fasting, a yellow note says *"Some tests need N hours of fasting. Choose an early morning slot."*, and the first fasting-friendly slot is selected for you.
- If a day has no slots, the page says *"No visit times on <date>. Pick another day, or call <phone> to book."*
- Press **Add patient details**.

Default time slots, the same every day until the lab changes them (see [section 5](#5-for-the-owner--administrator-erp)):

| Slot | Good for fasting |
|---|---|
| 6:30 – 8:00 AM | Yes |
| 8:00 – 9:30 AM | Yes |
| 9:30 – 11:00 AM | No |
| 1:00 – 2:30 PM | No |
| 4:00 – 5:30 PM | No |

**Step 3: Patient & payment**

| Field | Required? | Rules | Message if wrong |
|---|---|---|---|
| **Full name** | Yes | At least 2 characters | *Enter the patient's full name.* |
| **Age** | Optional | Whole number 0–120 | *Enter an age between 0 and 120.* |
| **Gender** | Yes (default Female) | Female / Male / Other | — |
| **Mobile number** (+977) | Yes | 10 digits starting with **98** or **97** | *Enter a mobile number.* / *Enter a 10-digit mobile number starting with 98 or 97.* |
| **Email** | Optional | A valid email address | *Check the email address.* |

The hint under the mobile field reads: *"You'll need this number with your booking ID to get reports."*

**How will you pay at the lab?**

The patient picks **Cash**, **QR / Wallet** (Fonepay, eSewa or Khalti) or **Card**. Nothing is charged online. The choice is only recorded on the booking so the front desk knows what to expect, and staff can change it on the desk.

Press **Confirm booking · Rs. X**. It shows **Booking…** while it works.

**Errors the booking can show**

| Message | Why |
|---|---|
| *Pick a visit day between … and ….* | The chosen day is outside the bookable range |
| *Pick one of the available time slots for that day.* | The lab changed its slots while the patient was booking |
| *"<test>" is no longer available. Please remove it from your cart.* | The test was unlisted in the meantime |
| *Website bookings are not set up yet. Please call the lab.* | No company is configured in the ERP (see section 5) |
| *The lab system is not reachable right now. Please try again shortly.* | The ERP is offline |

For security, one mobile number can make at most **10 bookings per hour**.

**The confirmation screen**

After booking, the cart is emptied and the patient sees:

- **Booking received**, and *"Booking ID SAL-ORD-…. The lab will confirm your visit. Keep this ID with your phone number to download reports."* The booking starts as **Requested** on the front desk.
- The visit day and time, the number of items, the total and *Pay at the lab by cash / QR / card*.
- A fasting reminder, if needed.
- **When you come in**:
  - Show the booking ID at the front desk.
  - The fasting instructions.
  - Bring any prescription and a list of medicines.
  - The address, with **Directions**.
- Buttons:
  - **Print or save slip**: prints a clean slip without the website header and footer, or saves it as a PDF.
  - **Where to find reports**.
  - **Back to home**.

> ⚠️ Patients should note or print the booking ID. Reloading the page clears the confirmation screen, though the booking itself is safe in the ERP.

**What the booking creates in the ERP**

1. **Customer.** One per mobile number; an existing customer is reused.
2. **Patient** (Healthcare). One per mobile number and name. Family members sharing one mobile each get their own Patient under the same Customer.
3. **Sales Order**, saved as a **draft**. Its name is the booking ID. It contains:
   - One line per test or package, with **current ERP prices**.
   - The **Lab Booking** tab filled in:
     - Status **Requested**, Source **Website**.
     - Visit slot, delivery date = the visit date.
     - **Mode of payment** (Cash, QR / Wallet or Card), payment status **Unpaid**.
     - The patient's name, age, gender, mobile and email.
     - The MRP total and the fasting hours needed.

### 3.7 Downloading reports

1. Go to **Reports** (`/reports`).
2. Enter the **Phone number** used for the booking and the **Booking ID** (e.g. `SAL-ORD-2026-00001`).
   - The phone can be written with or without +977.
3. Press **Get reports**.

The page shows the patient's name, the booking and the visit date, then one line per test:

| Status | Meaning | Button |
|---|---|---|
| **Ready** (*Released <date, time>*) | The lab has approved the booking's report | **Download PDF** |
| **Processing** | The sample is in and results are being entered or approved | **Not ready** (disabled) |
| **Awaiting sample** | The test was booked but the sample has not been collected | **Not started** (disabled) |

**Download PDF** saves the booking's Diagnostic Report as a PDF file. It covers every test in the booking, so every line downloads the same report. Results are only released once the whole report is approved. The phone number is never put into a link.

Bookings made before the lab moved to Observation Templates still download their old Lab Test reports.

If the details don't match, or the booking was cancelled, the page shows: *"We couldn't find a booking with that phone number and booking ID."* The message is the same in every case on purpose, so nobody can guess other people's bookings. A booking ID can be looked up at most 20 times an hour.

---

## 4. For staff

### 4.1 Getting staff access

A staff member needs a **user account in the ERP** with the role **Lab Staff**. **System Manager** users and the **Administrator** also have access. To give access:

1. In the ERP, open **User**, then the person's user (or create one).
2. Under **Roles**, tick **Lab Staff**, then **Save**.

To remove access, untick the role or disable the user. They lose access the next time they open a staff page.

The Lab Staff role can:

| Area | Permissions |
|---|---|
| Observation Templates, Item Prices, Medical Departments, Diagnoses | Read, write and create |
| Items, Practitioner Schedules, Website Settings, Sales Orders | Read and write |
| Customers and Patients | Read |
| Sample Collections | Read, write and submit |
| Observations | Read, write, create and submit |
| Diagnostic Reports | Read, write and print |
| Lab Test Templates | Read (the old catalogue) |
| Lab Tests | Read and print (reports of older bookings) |

### 4.2 Signing in and out

1. Click **Staff area** (in the top strip, the footer or the phone menu), or go to `/login`.
2. Enter your **Email or username** and **Password**: the same as for the ERP.
3. Press **Sign in**.
   - You land on **Lab visits**. **Tests & prices** is the second tab in the staff bar.

| Message | Meaning |
|---|---|
| *Incorrect email or password.* | Wrong details |
| *This account doesn't have staff access to the website.* | The user lacks the Lab Staff role |
| *Enter your email or username.* / *Enter your password.* | A field was left empty |

- **The staff bar** (under the navigation bar) shows **Staff**, two tabs (**Lab visits** and **Tests & prices**), your name and **Sign out**.
- **The sign-in lasts 8 hours.** Signing out of the ERP also signs you out here. Either way, you are sent back to the sign-in page and return to the same page after signing in again.
- **Sign out** ends both the website session and your ERP session.

### 4.3 Front desk: Lab visits (`/desk`)

This is the front desk's working screen. It **refreshes itself every minute**, so new website bookings appear without reloading.

**At the top**

- The title (e.g. **Lab visits · Today**).
- *"N visits booked · Rs. X still to collect"*. "Still to collect" is the total of unpaid, non-cancelled bookings for that day.
- **Yesterday / Today / Tomorrow** buttons and a date picker.
- A search box: **Booking ID, name or mobile**.
  - Search looks across **all days**, not just the chosen one.
  - Use it when a patient walks in with their booking ID or phone number.
- Status filters, each with a count: **All**, **Requested**, **Confirmed**, **Collected**, **Completed**, **Cancelled**.

**The list**

Visits are grouped by time slot (e.g. **6:30 – 8:00 AM · 4 visits**), in time order. Each row shows:

- The patient's name, age and gender.
- The booking ID, and the mobile number (tap to call).
- The tests booked, and a **Fasting N hrs** tag where relevant.
- The status, and **Reports X/Y** (how many booked tests have every result approved).
- Once paid, the booking's **Sample Collection** number and status (Pending, Partly Collected, Collected), linking to it in the ERP.
- The total, with a **Paid / Unpaid** button.
- Action buttons (see below), **Cancel**, and an icon that opens the booking in the ERP.

**Booking statuses**

| Status | Meaning | Buttons shown |
|---|---|---|
| **Requested** | New booking from the website | **Confirm**, **Sample collected** (for a patient who is already at the lab and has paid) |
| **Confirmed** | The lab has accepted the booking (e.g. called the patient) | **Sample collected** |
| **Collected** | The sample has been taken | **Mark completed** |
| **Completed** | All done | None |
| **Cancelled** | Cancelled | None |

Rules:

- Statuses only move forward (**Requested → Confirmed → Collected → Completed**). Steps can be skipped, but a booking can never go back.
- **Cancel** is possible from any status except Completed. It asks *"Cancel booking … for …?"* first.
  - A cancelled booking cannot be reopened: make a new one instead.
  - Patients can no longer look up reports for a cancelled booking.
- **Sample collected** and **Mark completed** need the booking to be **Paid** first. Otherwise you see *"… isn't paid yet. Mark it paid first: paying creates its Sample Collection."*
- **Paid / Unpaid** can be switched either way, except on cancelled bookings.
- The **mode of payment** dropdown next to it (Cash, QR / Wallet, Card) shows what the patient chose when booking. Change it if they pay a different way.
- Every change is recorded as a comment on the Sales Order in the ERP, e.g. *"Status: Confirmed (front desk)"*.

> ℹ️ **The buttons also keep the ERP in step:**
> - **Confirm**, **Sample collected** or **Mark completed** submits the booking's Sales Order (ERP status goes from **Draft** to **To Bill**).
> - **Unpaid → Paid** asks for confirmation (and confirms a booking that was still **Requested**), then creates and submits a **Sales Invoice** and a **Payment Entry** using the booking's mode of payment (Cash → Cash, QR / Wallet → QR / Wallet, Card → Credit Card). The Sales Order becomes **Completed** and the invoice number appears on the row.
> - The invoice carries the booking's patient, so submitting it makes the ERP create the booking's **Sample Collection** and **Diagnostic Report**, both linked to the booking (**Website booking** field). A message offers **Open in ERP**. If the booking has no patient, it says so and you create the Sample Collection by hand.
> - **Sample collected** moves the booking to **Collected** and links to its Sample Collection, where the lab ticks the rows and presses **Mark Collected** before submitting it.
> - **Paid → Unpaid** cancels that payment and invoice again (asks first).
> - **Cancel** cancels the Sales Order in the ERP. A paid booking must be marked unpaid first.
> - Each row shows the ERP status (e.g. *ERP · Draft*, *ERP · To Bill*, *ERP · Completed*).
> - The status also follows the lab work done in the ERP. Collecting the sample (the first Observation) moves it to **Collected**. Once the **Diagnostic Report** is **Approved**, the booking becomes **Completed** by itself. A payment recorded in the ERP marks it **Paid** (and **Confirmed**), and an invoice made in the ERP from the Sales Order gets the patient filled in, so it also creates the Sample Collection. Status only ever moves forward.

If two people change the same booking at once, or the ERP rejects a change, the screen undoes it and shows the reason.

### 4.4 Tests & prices (`/admin`)

The price manager. Changes save directly to the Observation Templates in the ERP, and the public website shows them within about a minute. Result rows inside a test (components that are not billable) are not listed.

- **Filter by name or code** narrows the table.
- The table lists every test and package, listed or not (up to 500):
  - **Code**, **Test**, **Department** (packages show **Package**).
  - **MRP (Rs.)** and **Offer (Rs.)**: edit them directly.
  - **Discount %**: calculated; red if the offer is above the MRP.
  - **Website**: **Listed** or **Hidden**.
- Changed rows are highlighted. Hidden rows are dimmed.

To save:

1. Edit any prices or toggles.
2. Press **Save N changes**. **Discard** throws the edits away.
   - If a price box is empty, the button reads **Fill in N empty prices** and the box shows **Required**.

Rules (if any row breaks one, **nothing** is saved and the message names the test):

| Message | Rule |
|---|---|
| *<test>: offer price must be more than zero.* | The offer price must be above 0 |
| *<test>: offer price can't be higher than MRP.* | The offer can't exceed the MRP (when an MRP is set) |
| *<test>: set a URL slug before listing it on the website.* | A test needs a URL slug before it can be listed. The toggle is greyed out until then, with the tooltip *"Set a URL slug in the ERP first"*. |

Changing the offer price also updates the item's selling price in the ERP.

A template ticked **Hidden from website** stays off the website even when marked Listed. Untick it in the ERP, or switch it to **Listed** here.

### 4.5 Releasing reports to patients

The flow is **Paid → Sample Collection → Observations → Diagnostic Report**:

1. Mark the booking **Paid** on **Lab visits** (or bill it in the ERP). The ERP creates the booking's **Sample Collection** and **Diagnostic Report**.
2. Press **Sample collected**, then open the Sample Collection (**Open in ERP** on the message, the link on the row, or the **Sample Collection** list filtered by **Website booking**).
3. On the Sample Collection, **while it is still a draft**, tick the sample rows and press **Mark Collected**. This creates one **Observation** per result. Submit the Sample Collection only after that: once submitted, its rows can't be ticked any more. If it was submitted too early, **Cancel** it, then **Amend**, and collect in the amended draft.
4. Enter each result on the Observations (or from the Diagnostic Report), then **Approve** them.
5. When every result is approved, the Diagnostic Report turns **Approved** and the booking turns **Completed**.

Until then the patient sees **Awaiting sample** (not collected) or **Processing** (collected, results pending). Once the report is approved they see **Ready** and can download the PDF. The PDF uses the Diagnostic Report's **default print format** in the ERP (the ERP's own **Diagnostic Report** format otherwise), so set that format up the way you want patients to see it.

> ⚠️ **After the switch from Lab Test Templates:** the tests were converted automatically, keeping the same Items and prices. Normal ranges were copied as text and units were often blank. Open each Observation Template once and check its **Reference Ranges** and **Permitted Unit**.

### 4.6 A typical day

1. **Morning:** open **Lab visits → Today**. Check the **Requested** bookings and press **Confirm**, calling patients where needed. Remind fasting patients.
2. **As patients arrive:**
   - Search by booking ID or mobile.
   - Mark **Paid** when they pay. This creates their Sample Collection.
   - Press **Sample collected** once the sample is taken. Walk-ins with a website booking can go straight from Requested to Paid and **Sample collected**.
3. **In the lab:** open the booking's Sample Collection (still a draft), tick the rows and press **Mark Collected**, and enter the results on the Observations.
4. **When results are ready:** approve the Observations. The Diagnostic Report turns **Approved**, the booking becomes **Completed** on its own, and the patient can download the report.
5. **End of day:** check that **Rs. X still to collect** is 0, and look at **Tomorrow** to prepare.

---

## 5. For the owner / administrator (ERP)

All of this is done in the ERP (Frappe Desk).

### 5.1 Lab details, hours and booking rules

Go to **Website Settings → Lab Website** tab.

| Section | Field | What it controls | Default |
|---|---|---|---|
| Lab details | **Phone (tel: link)** | The number dialled from **Call** buttons, with the country code | set at install |
| | **Phone (display)** | The number as shown on the site | set at install |
| | **Google Maps URL** | Where **Directions** links go | set at install |
| | **Short address** | Shown in the top strip and on test pages | set at install |
| | **Full address** | Shown on the booking, the confirmation and the footer | set at install |
| Opening hours | **Time Zone** | Used for **Open now/Closed**, "Today" and booking days | Asia/Kathmandu |
| | **Opens at (hour, 24h)** | E.g. 7 = 7 AM | 7 |
| | **Closes at (hour, 24h)** | E.g. 19 = 7 PM | 19 |
| Pricing display | **Show MRP and discounts** | Show or hide the struck-through MRP and "% off" on tests | On |
| Booking | **Company for website bookings** | The company the Sales Orders are created under. It must be set. | default company |
| | **Bookable days ahead** | How many days ahead patients can book (from tomorrow) | 6 |
| | **Item Group for new tests** | Only used by the demo data | Laboratory |
| | **Lab visit slots schedule** | The Practitioner Schedule holding the time slots | Lab Visit Slots |

Opening hours are whole hours and apply to every day of the week. They only drive the **Open now / Closed** label; the bookable times come from the slot schedule below.

### 5.2 Visit time slots and closed days

1. Open **Practitioner Schedule → Lab Visit Slots**.
2. Each row in **Time Slots** is one bookable slot: **Day**, **From Time**, **To Time**, and the tick box **Good for fasting tests**.
3. Add, change or delete rows and **Save**. The website updates within about a minute.

- **To close the lab on a weekday** (e.g. Saturday), delete all of that day's rows. The day then shows as **Closed** when booking.
- **Disabling** the schedule removes every slot, which stops all online booking.

### 5.3 Putting a test on the website

Open **Observation Template**, choose the test, and fill in the **Website** tab:

| Field | What it does |
|---|---|
| **Listed on website** | Tick to show the test |
| **Website package** | Leave unticked for a test (see [5.4](#54-packages)) |
| **Hidden from website** | Keeps it off the website even when listed |
| **URL slug** | Short unique ID used in the link, e.g. `cbc` gives `/tests/cbc`. Lowercase letters, numbers and dashes. **Required to list.** |
| **Also known as** | Other names, which are also searchable (e.g. "HbA1c") |
| **MRP** | The list price shown struck through. The website never shows an MRP lower than the offer price. |
| **Fasting hours** | 0 = no fasting |
| **Report time** | Free text, e.g. "same day", "next day", "6 hours" |
| **Parameters** | Number of parameters measured |
| **Website sort order** | Lower numbers appear first under "Most relevant" |
| **Website description** | Shown as **About this test** |
| **Often booked for** | Conditions (Diagnoses) linked to the test. They drive condition search, the chips and related tests. |

The standard template fields also used on the website:

- **Observation** (the test name; **Preferred Display Name** is shown instead if set) and **Abbr** (the code).
- **Medical Department**: the category on the website.
- **Sample** (e.g. Blood), with **Sample Collection Required** ticked so it goes to the Sample Collection.
- **Rate**: the offer price. **Is Billable** must be ticked.
- **Item**: needed for booking. A new billable template creates its own Item.
- **Reference Ranges** and **Permitted Unit**: printed on the report.
- For a test with several results (e.g. KFT), tick **Has Component** and add each result as its own (non-billable) Observation Template in **Components**. A test sold on its own can also be a component; for example, **Thyroid Profile (T3, T4, TSH)** has the components **Total T3**, **Total T4** and the **TSH** test, so the report has one result box for each.
- Changing a test's components only affects bookings invoiced afterwards. Bookings invoiced before the change keep the results they were created with.
- The app sets typical adult ranges on Total T3 (80–200 ng/dL), Total T4 (5.1–14.1 µg/dL) and TSH (0.4–4.0 µIU/mL). Check them against your lab's own ranges.

**A test appears on the website when** it is ticked **Listed**, is **not hidden**, and has a **URL slug**.

### 5.4 Packages

A package is an **Observation Template** with **Has Component** ticked:

1. Tick **Has Component** and add the tests in **Components**. Only tests that are listed on the website count on the website.
2. Tick **Is Billable** and set the price (**Rate**).
3. In the **Website** tab tick **Listed** and **Website package**, and fill in **URL slug** and **Package: who it is for**.

The ERP allows components to be nested up to 3 levels (package → test → result).

The package's MRP, fasting hours and parameter count are worked out from its tests automatically. A package with no listed tests is not shown.

### 5.5 Categories (departments)

The categories are **Medical Departments**:

- Set the **Website category label** (the name shown on the site) and the **Website sort order**.
- Only categories with at least one listed test appear.

### 5.6 Conditions (search by condition)

The conditions are **Diagnoses**:

- **Website key**: a short lowercase word, e.g. `diabetes`. It must be unique. Leave it blank to keep the diagnosis off the website.
- **Show as home-page chip**: puts it on the home page, the menus and the search suggestions.
- **Website sort order**.

Then link conditions to tests with **Often booked for** on each test.

**Popular tests** on the home page are fixed to CBC, HbA1c, Thyroid (TFT) and Lipid, using the slugs `cbc`, `hba1c`, `tft` and `lipid`. Each shows only if listed; if none are listed, the first four tests are shown instead. Changing this list needs a developer.

### 5.7 Finding bookings in the ERP

- Website bookings are **Sales Orders**. Use the filters **Booking status** and **Mobile** in the Sales Order list.
- Each one has a **Lab Booking** tab with the website booking details and the patient section.
- Each order line has a **Lab** section: the Observation Template, the MRP and the fasting hours. Older bookings also show the Lab Test Template they were booked with.
- Each paid booking has a **Sample Collection** and a **Diagnostic Report** with **Website booking** set to the Sales Order.
- Bookings arrive as **drafts**. Submitting, invoicing and payment entries follow your normal ERP process.
- Sales Orders created by staff in the ERP can also appear on the desk if their **Booking status** is set. The mobile number is checked: it must be 10 digits.

### 5.8 Staff accounts

See [4.1](#41-getting-staff-access). There is also a special user **Lab Website** (`website@lab.local`). The website uses it to talk to the ERP. It has no desk access. **Do not delete or disable it**, or the public site stops working.

---

## 6. Troubleshooting & FAQ

| Problem | What to check |
|---|---|
| A test doesn't appear on the website | It is ticked **Listed on website**, is **not disabled**, and has a **URL slug**. Wait up to a minute after saving. |
| A package doesn't appear | **Website package** and **Has Component** are ticked, it is listed and has a slug, and it includes at least one **listed** test |
| No Sample Collection after marking Paid | The booking needs a patient (**Lab Booking** tab), its tests must be Observation Templates with **Sample Collection Required**, and **Healthcare Settings → Create Observation on Sales Invoice Submit** must be on (Pathology Lab turns it on at every migrate) |
| Can't tick the rows or see **Mark Collected** on a Sample Collection | It is already submitted. **Cancel** it, then **Amend**, and press **Mark Collected** in the draft. |
| *"… isn't paid yet. Mark it paid first"* | The sample can only be recorded once the booking is paid, because paying creates its Sample Collection |
| A condition chip is missing | The Diagnosis has a **Website key** and **Show as home-page chip** ticked |
| The site says **Closed** during opening hours | Check **Opens at / Closes at** and the **Time Zone** in Website Settings |
| Patients can't pick a day | That weekday has no rows in **Lab Visit Slots**, or the schedule is disabled |
| *"Website bookings are not set up yet. Please call the lab."* | Set **Company for website bookings** in Website Settings |
| A patient can't find their report | Check the phone number and booking ID match the Sales Order. The booking's **Diagnostic Report** must be **Approved** (every Observation approved). The booking must not be cancelled. |
| The report PDF looks wrong | Change the Diagnostic Report's **default print format** in the ERP |
| A staff member can't sign in | They use their ERP email or username and password. Their user needs the **Lab Staff** role and must be enabled. |
| A staff member is suddenly sent back to the sign-in page | The 8-hour session ended, or they signed out of the ERP. Sign in again. |
| A price change doesn't show | Wait up to a minute and reload. Check the template isn't **Hidden from website**. |
| *"The lab system is not reachable right now."* | The ERP server is down or unreachable from the website server. Contact your administrator. |
| A booking is on the wrong day | Staff can update the Sales Order in the ERP. The desk shows the **delivery date** as the visit day. |

---

## 7. Known limitations to be aware of

These are current behaviours of the system, worth knowing before handover.

1. **No SMS or email is sent.** The booking ID is shown on screen only, so patients should print or save the slip. If SMS or email is connected in the ERP later, the website wording can mention it.
2. **No online payment.** Patients pay at the lab; the website only records the mode they plan to use (Cash, QR / Wallet or Card).
3. **Opening hours are the same every day.** Closed weekdays affect booking, through the slot schedule, but not the **Open now / Closed** label.
4. **The confirmation screen is not kept** if the page is reloaded. The booking stays in the ERP and staff can look it up by mobile number on the desk.
5. **Popular tests on the home page are fixed** (CBC, HbA1c, TFT, Lipid) and can only be changed by a developer.

---

## Appendix A: Setup and running

*For the administrator or IT person. Full technical notes are in `frontend/README.md`.*

**ERP side** (once per site, on the bench server):

```bash
bench --site <site> migrate                                   # adds the custom fields, roles, permissions, default settings and time slots
bench --site <site> execute pathology_lab.setup.demo.seed           # optional: 18 demo tests, 4 packages, 10 categories, 27 conditions
bench --site <site> execute pathology_lab.setup.website_user.create # creates the Lab Website user and prints its API key and secret
```

Running `website_user.create` again issues a **new** secret, and the old one stops working.

**Website side** (the `frontend/` folder, Node 22). Copy `.env.example` to `.env` and fill in:

| Setting | Meaning |
|---|---|
| `FRAPPE_URL` | The ERP's address, as seen from the website server |
| `FRAPPE_SITE` | Optional: the site name, if the ERP is reached by IP on a multi-site bench |
| `FRAPPE_API_KEY`, `FRAPPE_API_SECRET` | From `website_user.create` |
| `SESSION_SECRET` | A random secret of at least 32 characters, used to protect staff sign-ins |

Keep `.env` private. Never share it or commit it.

```bash
npm install
npm run build
PORT=3000 npm start      # production; serve it behind HTTPS (staff sign-in requires it)
npm run dev              # development, at http://localhost:3000
```

**Automated checks:**

```bash
npm run typecheck
bench --site <site> run-tests --module pathology_lab.tests.test_website_api
bench --site <site> run-tests --module pathology_lab.tests.test_desk
```

Both test modules need the demo seed.

---

## Appendix B: Quick reference of rules and limits

| Rule | Value |
|---|---|
| Tests in a comparison | Up to 3 |
| Price filter step | Rs. 100 |
| Items in a cart | Up to 30. The cart is kept 30 days on the device. |
| Bookable days | Tomorrow to *Bookable days ahead* (default 6) |
| Mobile number | 10 digits starting with 98 or 97 (+977 optional) |
| Patient name | At least 2 characters, at most 140 |
| Age | 0–120, optional |
| Payment | Paid at the lab; mode recorded: Cash, QR / Wallet or Card |
| Bookings per mobile number | 10 per hour |
| Report look-ups per booking | 20 per hour, and 60 downloads per hour |
| Staff sign-in lasts | 8 hours |
| Front desk refreshes | Every 60 seconds; lists up to 300 bookings |
| Tests & prices table | Up to 500 templates; 1–500 changes per save |
| Website catches up with ERP changes | Within about 1 minute |
| Booking statuses | Requested → Confirmed → Collected → Completed; or Cancelled. Never backwards. |
| Booking ID format | `SAL-ORD-YYYY-#####` (the Sales Order name) |
