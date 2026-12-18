import { addDays, addMonths, addYears, daysBetween, type IsoDate } from "./dates.ts"
import { isClearDay, isUncertainDay } from "./holidays.ts"
import { isCommercialVehicle, type BuyerType } from "./warranty.ts"

export interface CoolingOff {
  applies: boolean
  endsOn: IsoDate | null   // the right lasts to the end of this day
  uncertain: boolean       // a day in the window has an unannounced holiday
  reason: string | null
}

// Motor Car Traders Act s 43: three clear days after signing, not counting
// Saturdays, Sundays or Victoria-wide public holidays.
export function coolingOff(
  signedOn: IsoDate,
  buyerType: BuyerType,
  category: string | null,
  publicAuction: boolean,
): CoolingOff {
  if (buyerType === "trader") return { applies: false, endsOn: null, uncertain: false, reason: "Buyer is a motor car trader" }
  if (buyerType === "body_corporate") return { applies: false, endsOn: null, uncertain: false, reason: "Buyer is a body corporate" }
  if (isCommercialVehicle(category)) return { applies: false, endsOn: null, uncertain: false, reason: "Commercial vehicle (s 43(7))" }
  if (publicAuction) return { applies: false, endsOn: null, uncertain: false, reason: "Public auction (s 43(7))" }

  let day = signedOn
  let counted = 0
  let uncertain = false
  while (counted < 3) {
    day = addDays(day, 1)
    if (isUncertainDay(day)) uncertain = true
    if (isClearDay(day)) counted++
  }
  return { applies: true, endsOn: day, uncertain, reason: null }
}

// Cooling-off keeps $100 or 1% of the price, whichever is greater (s 43(4)).
export function coolingOffRetention(price: number): number {
  return Math.max(100, Math.round(price) / 100)
}

// Schedule 2 clause 5(1): forfeit on the buyer's default is capped at 5%.
export function maxForfeit(price: number): number {
  return Math.round(price * 5) / 100
}

export function isUnder18(dateOfBirth: IsoDate | null, on: IsoDate): boolean | null {
  if (!dateOfBirth) return null
  return addYears(dateOfBirth, 18) > on
}

export interface Deadline {
  code: string
  title: string
  dueOn: IsoDate
  source: string
}

export interface DealFacts {
  signedOn: IsoDate | null
  deliveryDateAgreed: IsoDate | null
  deliveredOn: IsoDate | null
  registered: boolean
  buyerType: BuyerType
  tradeInDeliveredOn: IsoDate | null
  tradeInPayout: number
  roadworthyIssuedOn: IsoDate | null
}

export function dealDeadlines(deal: DealFacts): Deadline[] {
  const out: Deadline[] = []
  const retail = deal.buyerType !== "trader"

  if (deal.signedOn) {
    out.push({ code: "rescission_window", title: "Buyer can seek rescission or withdraw until", dueOn: addMonths(deal.signedOn, 3), source: "Act ss 45, 88B" })
  }
  if (deal.deliveryDateAgreed && !deal.deliveredOn) {
    out.push({ code: "late_delivery", title: "Buyer may terminate if not delivered by", dueOn: addDays(deal.deliveryDateAgreed, 14), source: "Regs Sch 2 cl 3(1)" })
  }
  if (deal.deliveredOn && retail && deal.registered) {
    out.push({ code: "vicroads_lodge", title: "Lodge transfer, duty, fee and roadworthy with VicRoads by", dueOn: addDays(deal.deliveredOn, 14), source: "Road Safety (Vehicles) Regs r 90(2)" })
  }
  if (deal.tradeInDeliveredOn && deal.tradeInPayout > 0) {
    out.push({ code: "trade_in_payout", title: "Pay out the trade-in's financier by", dueOn: addDays(deal.tradeInDeliveredOn, 28), source: "Regs Sch 2 cl 4(5)" })
  }
  if (deal.roadworthyIssuedOn && !deal.deliveredOn && retail && deal.registered) {
    out.push({ code: "roadworthy_expiry", title: "Roadworthy stops being current after", dueOn: addDays(deal.roadworthyIssuedOn, 30), source: "Act s 42A(4)" })
  }
  return out.sort((a, b) => a.dueOn.localeCompare(b.dueOn))
}

export function stockDeadlines(acquiredOn: IsoDate, writtenOffUnreported: boolean, transferToDealerPending: boolean): Deadline[] {
  const out: Deadline[] = []
  if (writtenOffUnreported) {
    out.push({ code: "written_off_report", title: "Report the written-off car to VicRoads by (and before sale)", dueOn: addDays(acquiredOn, 7), source: "Road Safety (Vehicles) Regs r 103" })
  }
  if (transferToDealerPending) {
    out.push({ code: "transfer_to_dealer", title: "Transfer registration into the dealer's name by", dueOn: addDays(acquiredOn, 14), source: "Road Safety (Vehicles) Regs r 91(1)" })
  }
  out.push({ code: "record_retention", title: "Keep the records until at least", dueOn: addYears(acquiredOn, 7), source: "Act s 83A (6 years); VicRoads dealer agreement (7 years)" })
  return out
}

export function roadworthyIsCurrent(issuedOn: IsoDate, deliveredOn: IsoDate): boolean {
  const age = daysBetween(issuedOn, deliveredOn)
  return age >= 0 && age <= 30
}
