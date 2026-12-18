import { daysBetween, type IsoDate } from "./dates.ts"
import { isUnder18, roadworthyIsCurrent } from "./deal.ts"
import { isCommercialVehicle, type BuyerType } from "./warranty.ts"

export interface Finding {
  code: string
  level: "block" | "warn"
  message: string
  source: string
}

export interface StockFacts {
  hasAcquisitionEntry: boolean
  acquisitionSigned: boolean
  ownedByDealer: boolean
  sellerDateOfBirth: IsoDate | null
  acquiredOn: IsoDate
  category: string | null
  builtYear: number | null
  windowNoticeOn: IsoDate | null
  ppsrSearchedOn: IsoDate | null
  ppsrClear: boolean | null
  writtenOff: "no" | "statutory" | "repairable"
  writtenOffReportedOn: IsoDate | null
  isImport: boolean
  ravEntryOn: IsoDate | null
  registered: boolean
}

// Form 4 is not required for commercial vehicles (other than category NA)
// or cars built before 1943 (Act s 52(1), (7)).
export function needsWindowNotice(category: string | null, builtYear: number | null): boolean {
  if (builtYear !== null && builtYear < 1943) return false
  if (category?.toUpperCase() === "NA") return true
  return !isCommercialVehicle(category)
}

export function stockFindings(s: StockFacts, today: IsoDate): Finding[] {
  const out: Finding[] = []
  if (!s.hasAcquisitionEntry) {
    out.push({ code: "no_dealings_entry", level: "block", message: "No dealings book entry for this car's acquisition", source: "Act s 35(2)" })
  } else if (!s.acquisitionSigned) {
    out.push({ code: "dealings_unsigned", level: "block", message: "Acquisition entry is not signed, and no signed seller document is filed against it", source: "Act s 35(2)(b), (8)" })
  }
  if (!s.ownedByDealer) {
    out.push({ code: "consignment", level: "block", message: "The dealer does not own this car. Selling as agent for a member of the public is consignment selling", source: "Act s 36" })
  }
  if (isUnder18(s.sellerDateOfBirth, s.acquiredOn)) {
    out.push({ code: "seller_under_18", level: "block", message: "Car was bought from a person under 18", source: "Act s 37" })
  }
  if (needsWindowNotice(s.category, s.builtYear) && !s.windowNoticeOn) {
    out.push({ code: "no_window_notice", level: "block", message: "No Form 4 window notice generated, so the car cannot be displayed or advertised", source: "Act s 52(1); Regs r 11" })
  }
  if (s.ppsrClear === false) {
    out.push({ code: "ppsr_encumbered", level: "block", message: "PPSR shows a security interest that has not been cleared", source: "Act s 48" })
  } else if (!s.ppsrSearchedOn) {
    out.push({ code: "ppsr_missing", level: "warn", message: "No PPSR search recorded", source: "Act s 48" })
  }
  if (s.writtenOff !== "no" && !s.writtenOffReportedOn) {
    out.push({ code: "written_off_unreported", level: daysBetween(s.acquiredOn, today) > 7 ? "block" : "warn", message: "Written-off car not yet reported to VicRoads (7 days from acquisition, and before sale)", source: "Road Safety (Vehicles) Regs r 103" })
  }
  if (s.isImport && !s.ravEntryOn) {
    out.push({ code: "not_on_rav", level: "block", message: "Import is not yet on the Register of Approved Vehicles", source: "Road Vehicle Standards Act 2018 (Cth)" })
  }
  return out
}

export interface SaleFacts {
  buyerType: BuyerType
  buyerDateOfBirth: IsoDate | null
  signedOn: IsoDate | null
  deliveryOn: IsoDate
  roadworthyIssuedOn: IsoDate | null
  coolingOffEndsOn: IsoDate | null
  missingParticulars: string[]
}

export function deliveryFindings(stock: StockFacts, sale: SaleFacts, today: IsoDate): Finding[] {
  const out = stockFindings(stock, today).filter(f => f.code !== "no_window_notice" || sale.buyerType !== "trader")
  const retail = sale.buyerType !== "trader"

  if (retail && sale.missingParticulars.length) {
    out.push({ code: "contract_incomplete", level: "block", message: `Contract is missing: ${sale.missingParticulars.join(", ")}`, source: "Act s 41; Regs Sch 2" })
  }
  const minor = isUnder18(sale.buyerDateOfBirth, sale.signedOn ?? sale.deliveryOn)
  if (minor) {
    out.push({ code: "buyer_under_18", level: "block", message: "Buyer is under 18", source: "Act s 37" })
  } else if (minor === null && retail) {
    out.push({ code: "buyer_dob_missing", level: "warn", message: "Buyer's date of birth is not recorded, so the under-18 check cannot run", source: "Act s 37" })
  }
  if (retail && stock.registered) {
    if (!sale.roadworthyIssuedOn) {
      out.push({ code: "no_roadworthy", level: "block", message: "Registered car: a roadworthy certificate must be given before the buyer takes possession", source: "Act s 42A; Road Safety (Vehicles) Regs r 90(1)" })
    } else if (!roadworthyIsCurrent(sale.roadworthyIssuedOn, sale.deliveryOn)) {
      out.push({ code: "roadworthy_stale", level: "block", message: "Roadworthy must be issued no more than 30 days before delivery", source: "Act s 42A(4)" })
    }
  }
  if (sale.coolingOffEndsOn && sale.deliveryOn <= sale.coolingOffEndsOn) {
    out.push({ code: "delivery_in_cooling_off", level: "warn", message: `Taking delivery before the end of ${sale.coolingOffEndsOn} ends the buyer's cooling-off right. Make sure the buyer knows`, source: "Act s 43(2)" })
  }
  if (isCommercialVehicle(stock.category) && stock.category?.toUpperCase() !== "NA") {
    out.push({ code: "commercial", level: "warn", message: "Commercial vehicle: no cooling-off and no statutory warranty", source: "Act ss 43(7), 54(5)(a)" })
  }
  return out
}

export interface ContractParticulars {
  traderOrEmployeeName: string
  vehicleDescription: string
  regoOrVin: string
  price: number | null
  paymentTerms: string
  transferFeeAndDuty: number | null
  odometerAtSigning: number | null
  odometerBelievedTrue: boolean | null
  lmct: string
  serialNo: number | null
}

// Regs Sch 2 Part A, particulars (1) to (9).
export function missingParticulars(p: ContractParticulars): string[] {
  const missing: string[] = []
  if (!p.traderOrEmployeeName.trim()) missing.push("trader or negotiating employee")
  if (!p.vehicleDescription.trim()) missing.push("vehicle description")
  if (!p.regoOrVin.trim()) missing.push("registration number or VIN")
  if (p.price === null || p.price <= 0) missing.push("price")
  if (!p.paymentTerms.trim()) missing.push("time and manner of payment")
  if (p.transferFeeAndDuty === null) missing.push("transfer fee and duty")
  if (p.odometerAtSigning === null) missing.push("odometer reading")
  if (p.odometerBelievedTrue === null) missing.push("whether the odometer is believed true")
  if (!p.lmct.trim()) missing.push("LMCT number")
  if (!p.serialNo) missing.push("agreement serial number")
  return missing
}

export interface ListingFacts {
  text: string
  lmct: string
  driveAwayPrice: number | null
  rego: string
  vin: string
  registered: boolean
}

// Regs rr 18, 19: LMCT number, single all-in price, and rego (or VIN).
export function listingFindings(l: ListingFacts): Finding[] {
  const out: Finding[] = []
  const text = l.text.replace(/\s+/g, " ")
  const digits = text.replace(/[^\dA-Z]/gi, "").toUpperCase()

  if (!l.lmct || !new RegExp(`LMCT\\s*(No\\.?|number|#)?\\s*${l.lmct.replace(/\D/g, "")}`, "i").test(text)) {
    out.push({ code: "ad_no_lmct", level: "block", message: `Ad must show "LMCT ${l.lmct || "<number>"}"`, source: "Regs r 18" })
  }
  if (!l.driveAwayPrice) {
    out.push({ code: "ad_no_price", level: "block", message: "Ad must show the single price including all fees and duties", source: "Regs r 19(1)(a)" })
  }
  const id = (l.registered ? l.rego : l.vin).replace(/\W/g, "").toUpperCase()
  if (!id || !digits.includes(id)) {
    out.push({ code: "ad_no_identifier", level: "block", message: l.registered ? "Ad must show the registration number" : "Unregistered car: ad must show the VIN", source: "Regs r 19(1)(b), (c)" })
  }
  return out
}
