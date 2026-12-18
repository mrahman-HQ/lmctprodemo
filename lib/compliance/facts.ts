import type { DealingsEntry, Profile, SaleContract, StaffMember, Vehicle } from "@/lib/types"
import { addDays, daysBetween, type IsoDate } from "./dates.ts"
import { coolingOff, dealDeadlines, stockDeadlines, type Deadline } from "./deal.ts"
import { deliveryFindings, missingParticulars, stockFindings, type Finding, type StockFacts } from "./gates.ts"
import { driveAwayPrice } from "./pricing.ts"
import { statutoryWarranty, type WarrantyDecision } from "./warranty.ts"

// Test mode shows the module to founder accounts only.
export function complianceEnabled(profile: Pick<Profile, "vic_compliance" | "role"> | null): boolean {
  if (profile?.vic_compliance === "live") return true
  return profile?.vic_compliance === "test" && profile.role === "founder"
}

export function vehicleDescription(v: Pick<Vehicle, "year" | "make" | "model" | "variant" | "colour" | "body">): string {
  return [v.year, v.make, v.model, v.variant, v.body, v.colour].filter(Boolean).join(" ")
}

function builtYear(v: Vehicle): number | null {
  const d = v.built_date || v.compliance_date
  return d ? Number(d.slice(0, 4)) : v.year || null
}

export function acquisitionFor(vehicleId: string, entries: DealingsEntry[]): DealingsEntry | undefined {
  return entries
    .filter(e => e.kind === "acquisition" && e.vehicle_id === vehicleId)
    .sort((a, b) => b.entry_no - a.entry_no)[0]
}

export function disposalFor(acquisitionId: string, entries: DealingsEntry[]): DealingsEntry | undefined {
  return entries.find(e => e.kind === "disposal" && e.acquisition_id === acquisitionId)
}

export function stockFactsFor(v: Vehicle, entries: DealingsEntry[]): StockFacts {
  const acq = acquisitionFor(v.id, entries)
  return {
    hasAcquisitionEntry: !!acq,
    acquisitionSigned: !!acq?.signed_by && !!acq?.signed_document_ref,
    ownedByDealer: v.owned_by_dealer,
    sellerDateOfBirth: acq?.from_date_of_birth ?? null,
    acquiredOn: acq?.acquired_on ?? v.acquisition_date,
    category: v.vehicle_category,
    builtYear: builtYear(v),
    windowNoticeOn: v.window_notice_on,
    ppsrSearchedOn: v.ppsr_searched_on,
    ppsrClear: v.ppsr_clear,
    writtenOff: v.written_off,
    writtenOffReportedOn: v.written_off_reported_on,
    isImport: v.is_import,
    ravEntryOn: v.rav_entry_on,
    registered: v.registered,
  }
}

export function vehicleFindings(v: Vehicle, entries: DealingsEntry[], today: IsoDate): Finding[] {
  return stockFindings(stockFactsFor(v, entries), today)
}

export function warrantyFor(v: Vehicle, saleDate: IsoDate, buyerType: SaleContract["buyer_type"] = "individual"): WarrantyDecision {
  return statutoryWarranty({
    builtDate: v.built_date,
    complianceDate: v.compliance_date,
    saleDate,
    odometer: v.odometer,
    odometerUnit: v.odometer_unit,
    category: v.vehicle_category,
    isMotorcycle: false,
    buyerType,
    buyerHeldThreeMonths: false,
    publicAuction: false,
  })
}

export function pricesFor(v: Vehicle, on: IsoDate) {
  return driveAwayPrice(v.price, v.duty_class, on)
}

export function contractMissing(c: SaleContract): string[] {
  return missingParticulars({
    traderOrEmployeeName: c.negotiated_by,
    vehicleDescription: c.vehicle_description,
    regoOrVin: c.rego || c.vin,
    price: c.price,
    paymentTerms: c.payment_terms,
    transferFeeAndDuty: c.transfer_fee === null || c.duty === null ? null : c.transfer_fee + c.duty,
    odometerAtSigning: c.odometer_at_signing,
    odometerBelievedTrue: c.odometer_believed_true,
    lmct: c.lmct,
    serialNo: c.serial_no,
  })
}

export function coolingOffFor(c: SaleContract, v: Vehicle, signedOn: IsoDate) {
  return coolingOff(signedOn, c.buyer_type, v.vehicle_category, false)
}

export function contractDeliveryFindings(c: SaleContract, v: Vehicle, entries: DealingsEntry[], deliveryOn: IsoDate, today: IsoDate): Finding[] {
  return deliveryFindings(stockFactsFor(v, entries), {
    buyerType: c.buyer_type,
    buyerDateOfBirth: c.buyer_date_of_birth,
    signedOn: c.signed_at ? c.signed_at.slice(0, 10) : null,
    deliveryOn,
    roadworthyIssuedOn: c.rwc_issued_on,
    coolingOffEndsOn: c.cooling_off_ends_on,
    missingParticulars: contractMissing(c),
  }, today)
}

export interface TodoItem extends Deadline {
  subject: string
  overdue: boolean
  done: boolean
}

export function contractTodos(c: SaleContract, v: Vehicle | undefined, today: IsoDate): TodoItem[] {
  const subject = `Contract ${c.serial_no} · ${c.buyer_name || "buyer"} · ${c.vehicle_description}`
  const done: Record<string, boolean> = {
    vicroads_lodge: !!c.vicroads_lodged_on,
    trade_in_payout: !!c.trade_in_payout_paid_on,
    late_delivery: !!c.delivered_on,
    roadworthy_expiry: !!c.delivered_on,
    rescission_window: false,
  }
  return dealDeadlines({
    signedOn: c.signed_at ? c.signed_at.slice(0, 10) : null,
    deliveryDateAgreed: c.delivery_date,
    deliveredOn: c.delivered_on,
    registered: v?.registered ?? true,
    buyerType: c.buyer_type,
    tradeInDeliveredOn: c.trade_in_delivered_on,
    tradeInPayout: c.trade_in_payout,
    roadworthyIssuedOn: c.rwc_issued_on,
  })
    .filter(d => d.code !== "rescission_window")
    .map(d => ({ ...d, subject, done: done[d.code] ?? false, overdue: d.dueOn < today }))
}

export function vehicleTodos(v: Vehicle, entries: DealingsEntry[], today: IsoDate): TodoItem[] {
  const acq = acquisitionFor(v.id, entries)
  if (!acq?.acquired_on) return []
  const subject = vehicleDescription(v)
  return stockDeadlines(acq.acquired_on, v.written_off !== "no" && !v.written_off_reported_on, v.registered && !v.transfer_to_dealer_on)
    .filter(d => d.code !== "record_retention")
    .map(d => ({ ...d, subject, done: false, overdue: d.dueOn < today }))
}

export function staffFindings(s: StaffMember, today: IsoDate): Finding[] {
  if (!s.sells_cars || (s.ends_on && s.ends_on < today)) return []
  const out: Finding[] = []
  if (!s.form3_signed_on) {
    out.push({ code: "no_form3", level: "block", message: `${s.name}: no signed Form 3 declaration`, source: "Act s 35A(3)" })
  }
  const issued = s.police_check_issued_on
  const given = s.police_check_given_on
  const before = issued && given && given <= s.starts_on && daysBetween(issued, s.starts_on) <= 183
  const after = issued && given && given > s.starts_on && given <= addDays(s.starts_on, 42) && daysBetween(issued, given) <= 42
  if (!before && !after) {
    const graceLeft = !given && today <= addDays(s.starts_on, 42)
    out.push({
      code: "police_check",
      level: graceLeft ? "warn" : "block",
      message: graceLeft
        ? `${s.name}: police check due by ${addDays(s.starts_on, 42)} (issued no more than 6 weeks before it is given)`
        : `${s.name}: no valid police check (before start and no more than 6 months old, or within 6 weeks of start and no more than 6 weeks old)`,
      source: "Act s 35A(4)",
    })
  }
  return out
}
