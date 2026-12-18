// Source of truth: scripts/001_create_schema.sql
// Every interface here mirrors a row in the corresponding public.* table.
// If you change a column in SQL, change it here, and the build will tell you
// which UI references to update (assuming typescript.ignoreBuildErrors is off).

export type VehicleStatus = "Available" | "Reserved" | "Sold" | "Pending"
export type SaleStatus    = "Completed" | "Pending" | "Cancelled"
export type TaskStatus    = "todo" | "in_progress" | "done"
export type TaskPriority  = "low" | "medium" | "high"
export type ChatRole      = "user" | "assistant" | "system"
export type AiPersonality = "direct" | "friendly" | "formal"
export type ProfileRole   = "dealer" | "founder" | "support" | "analyst"
export type SubscriptionStatus =
  | "trialing"
  | "active"
  | "past_due"
  | "canceled"
  | "incomplete"
  | "paused"
export type PlanId = "software_ai" | "done_for_you" | "grow_for_you"
import type { DutyClass } from "./compliance/pricing.ts"
import type { BuyerType, OdometerUnit } from "./compliance/warranty.ts"
export type { BuyerType, DutyClass, OdometerUnit }
export type VicComplianceMode = "off" | "test" | "live"
export type WrittenOff = "no" | "statutory" | "repairable"
export type ContractStatus = "draft" | "signed" | "delivered" | "cooled_off" | "terminated"

// public.profiles — 1:1 with auth.users
export interface Profile {
  id: string
  dealer_name: string
  lmct: string
  abn: string
  acn: string
  address: string
  phone: string
  email: string
  website: string
  manager_pin: string
  warn_margin: number
  min_margin: number
  target_margin: number
  ai_name: string
  ai_personality: AiPersonality
  ai_training: string
  role: ProfileRole   // added by scripts/004 — gates /admin access
  // Billing (scripts/005)
  stripe_customer_id: string | null
  subscription_status: SubscriptionStatus
  plan: PlanId | null
  trial_ends_at: string | null
  vic_compliance: VicComplianceMode // scripts/010
  created_at: string
  updated_at: string
}

// public.vehicles — stock inventory
export interface Vehicle {
  id: string
  user_id: string
  make: string
  model: string
  year: number
  variant: string       // added by scripts/002 — trim level
  stock_number: string  // added by scripts/002 — dealer SKU
  colour: string
  body: string
  transmission: string
  fuel: string
  odometer: number
  rego: string
  rego_expiry: string | null
  vin: string
  price: number
  purchase_price: number
  recon_cost: number
  other_cost: number
  source: string
  acquisition_date: string
  status: VehicleStatus
  score: number
  notes: string
  features: string[]    // added by scripts/002 — listing bullets
  images: string[]
  ppsr_checked: boolean // added by scripts/005 — quality filter
  // Victorian compliance (scripts/010)
  built_date: string | null          // "YYYY-MM" or "YYYY-MM-DD"
  compliance_date: string | null
  vehicle_category: string | null    // compliance plate category, e.g. "MA"
  engine_number: string
  duty_class: DutyClass
  odometer_unit: OdometerUnit
  registered: boolean
  owned_by_dealer: boolean
  written_off: WrittenOff
  written_off_reported_on: string | null
  ppsr_searched_on: string | null
  ppsr_certificate: string
  ppsr_clear: boolean | null
  is_import: boolean
  sev_number: string
  rav_entry_on: string | null
  window_notice_on: string | null
  transfer_to_dealer_on: string | null
  created_at: string
  updated_at: string
}

// public.customers
export interface Customer {
  id: string
  user_id: string
  name: string
  phone: string
  email: string
  address: string
  license: string
  date_of_birth: string | null  // added by scripts/002 — required on VicRoads VP151
  interests: string
  notes: string
  hot: boolean
  lead_source: string           // added by scripts/005
  created_at: string
  updated_at: string
}

// public.sales — vehicle snapshot fields (make/model/year/rego) survive vehicle deletion
export interface Sale {
  id: string
  user_id: string
  vehicle_id: string | null
  customer_id: string | null
  make: string
  model: string
  year: number
  rego: string
  sale_price: number
  total_cost: number
  profit: number
  margin: number
  buyer_name: string
  buyer_email: string
  buyer_phone: string
  buyer_address: string
  buyer_license: string
  sale_date: string
  settlement_date: string | null
  status: SaleStatus
  notes: string
  payment_method: string     // added by scripts/003
  deposit_amount: number     // added by scripts/003
  warranty_type: string      // added by scripts/003
  warranty_months: number    // added by scripts/003
  created_at: string
  updated_at: string
  // Joined relations (when select includes them)
  vehicle?: Vehicle | null
  customer?: Customer | null
}

// public.dealings_book — Form 2, write-once (scripts/010)
export interface DealingsEntry {
  id: string
  user_id: string
  entry_no: number
  kind: "acquisition" | "disposal" | "correction"
  vehicle_id: string | null
  acquisition_id: string | null
  corrects_id: string | null
  premises: string
  recorded_at: string
  rego_or_stock_no: string | null
  stock_number: string | null
  make_model: string | null
  vehicle_type: string | null
  built_date: string | null
  compliance_date: string | null
  vin: string | null
  acquired_on: string | null
  odometer: number | null
  odometer_unit: OdometerUnit | null
  from_name: string | null
  from_address: string | null
  from_abn: string | null
  from_is_auction: boolean | null
  from_date_of_birth: string | null
  security_held_by: string | null
  security_paid_out: number | null
  security_paid_on: string | null
  signed_by: string | null
  signed_document_ref: string | null
  sold_to_name: string | null
  sold_to_address: string | null
  delivered_on: string | null
  rwc_number: string | null
  rwc_issued_on: string | null
  vicroads_acquisition_notice_on: string | null
  vicroads_disposal_notice_on: string | null
  rego_cancelled_on: string | null
  reason: string | null
  changes: Record<string, unknown> | null
}

// public.defect_notices — Form 5, write-once (scripts/010)
export interface DefectNotice {
  id: string
  user_id: string
  vehicle_id: string
  defects: { description: string; estimate: number }[]
  affixed_on: string
  created_at: string
}

// public.sale_contracts — Schedule 2 agreement (scripts/010)
export interface SaleContract {
  id: string
  user_id: string
  serial_no: number
  vehicle_id: string
  customer_id: string | null
  sale_id: string | null
  defect_notice_id: string | null
  status: ContractStatus
  negotiated_by: string
  buyer_type: BuyerType
  buyer_name: string
  buyer_address: string
  buyer_date_of_birth: string | null
  buyer_email: string
  buyer_phone: string
  vehicle_description: string
  rego: string
  vin: string
  price: number | null
  other_charges: number
  payment_terms: string
  deposit: number
  trade_in_description: string
  trade_in_allowance: number
  trade_in_payout: number
  trade_in_financier: string
  transfer_fee: number | null
  duty: number | null
  registration_amount: number
  charges_paid_by: "trader" | "purchaser"
  odometer_at_signing: number | null
  odometer_unit: OdometerUnit
  odometer_believed_true: boolean | null
  lmct: string
  warranty_applies: boolean
  promises: string
  finance_required: boolean
  finance_lender: string
  finance_amount: number | null
  finance_type: string
  finance_by: string | null
  delivery_date: string | null
  forfeit_amount: number
  signed_at: string | null
  cooling_off_ends_on: string | null
  copy_given_at: string | null
  rwc_number: string
  rwc_issued_on: string | null
  delivered_on: string | null
  trade_in_delivered_on: string | null
  trade_in_payout_paid_on: string | null
  duty_paid_on: string | null
  vicroads_lodged_on: string | null
  terminated_on: string | null
  termination_reason: string
  refund_amount: number | null
  refund_paid_on: string | null
  created_at: string
  updated_at: string
}

// public.staff_register — Form 3 and police checks (scripts/010)
export interface StaffMember {
  id: string
  user_id: string
  name: string
  position: string
  sells_cars: boolean
  starts_on: string
  ends_on: string | null
  form3_signed_on: string | null
  police_check_issued_on: string | null
  police_check_given_on: string | null
  police_check_ref: string
  created_at: string
  updated_at: string
}

// public.tasks
export interface Task {
  id: string
  user_id: string
  vehicle_id: string | null
  title: string
  description: string
  status: TaskStatus
  priority: TaskPriority
  due_date: string | null
  created_at: string
  updated_at: string
  // Joined relation
  vehicle?: Vehicle | null
}

// public.chat_history — MAX conversation memory
export interface ChatHistory {
  id: string
  user_id: string
  role: ChatRole
  content: string
  created_at: string
}

// public.email_settings — Resend (or other provider) per-user config
export interface EmailSettings {
  id: string
  user_id: string
  api_key: string
  sender_email: string
  sender_name: string
  created_at: string
  updated_at: string
}

// Computed values for the dashboard — not a table, lives in the UI layer
export interface DashboardStats {
  totalVehicles: number
  availableVehicles: number
  totalSales: number
  totalRevenue: number
  totalProfit: number
  pendingTasks: number
}
