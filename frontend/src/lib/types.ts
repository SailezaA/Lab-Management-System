// Shapes returned by pathology_lab.api.* (see apps/pathology_lab/pathology_lab/services/catalog.py).

export interface LabTest {
  /** URL slug, e.g. "cbc" */
  id: string
  code: string
  name: string
  aka: string
  cat: string
  /** Sample type from the Observation Template, e.g. Blood or Urine */
  sample: string
  /** Fasting hours; 0 = none */
  fast: number
  tat: string
  params: number
  mrp: number
  price: number
  cond: string[]
  about: string
}

export interface LabPackage {
  id: string
  name: string
  price: number
  forWho: string
  tests: string[]
  items: { id: string; name: string }[]
  mrp: number
  fast: number
  params: number
}

export interface Condition {
  k: string
  l: string
  showOnHome: boolean
}

export interface Slot {
  label: string
  goodForFasting: boolean
}

export interface LabSettings {
  phone: string
  phoneLabel: string
  mapsUrl: string
  address: string
  addressFull: string
  timeZone: string
  openHour: number
  closeHour: number
  showDiscounts: boolean
  bookingDaysAhead: number
  /** Every slot in the week (older field); use slotsByDay for a given date. */
  slots: Slot[]
  /** Visit slots per English weekday name, e.g. slotsByDay.Monday */
  slotsByDay: Record<string, Slot[]>
}

export interface Catalog {
  settings: LabSettings
  categories: string[]
  conditions: Condition[]
  tests: LabTest[]
  packages: LabPackage[]
}

export interface SearchResult {
  results: LabTest[]
  categoryCounts: Record<string, number>
  total: number
}

export interface TestDetail {
  test: LabTest
  related: LabTest[]
}

export interface BookingResult {
  bookingId: string
  collectionDate: string
  slot: string
  itemCount: number
  mrpTotal: number
  subtotal: number
  total: number
  maxFastingHours: number
}

export interface ReportLookup {
  patient: string
  bookingId: string
  collectedOn: string
  /** The Diagnostic Report is approved, so every result can be downloaded. */
  reportReady: boolean
  /** id is the report to download once ready (the Diagnostic Report, or a Lab Test for older bookings). */
  reports: { id: string | null; name: string; ready: boolean; state: 'awaiting' | 'processing' | 'ready'; date: string }[]
}

export interface PricingRow {
  name: string
  slug: string
  code: string
  testName: string
  cat: string
  mrp: number
  price: number
  listed: boolean
}

export interface StaffUser {
  user: string
  fullName: string
}

export type BookingStatus = 'Requested' | 'Confirmed' | 'Collected' | 'Completed' | 'Cancelled'
export type PaymentStatus = 'Unpaid' | 'Paid'

export interface DeskBooking {
  name: string
  date: string
  slot: string
  status: BookingStatus
  paymentStatus: PaymentStatus
  paymentMethod: string
  patientName: string
  age: number | null
  gender: string
  mobile: string
  maxFastingHours: number
  total: number
  items: string[]
  reportsTotal: number
  reportsReady: number
  /** Sample Collection made from the paid invoice, and its status (Pending, Partly Collected, Collected). */
  sampleCollection: string
  sampleCollectionStatus: string
  sampleCollectionUrl: string
  /** Diagnostic Report for the booking; Approved once every result is. */
  diagnosticReport: string
  diagnosticReportStatus: string
  deskUrl: string
  /** ERP side: "Draft" until confirmed, then the Sales Order status (To Bill, Completed, Cancelled…). */
  erpStatus: string
  /** Submitted Sales Invoice for this booking, once paid. */
  invoice: string
  /** ERP status of that invoice: Unpaid, Paid, Overdue… */
  invoiceStatus: string
  invoiceUrl: string
}

export interface DeskDay {
  date: string
  today: string
  counts: Record<BookingStatus, number>
  unpaidTotal: number
  bookings: DeskBooking[]
}
