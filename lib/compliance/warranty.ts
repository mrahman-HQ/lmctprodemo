import { addDays, addMonths, addYears, manufactureDate, type IsoDate } from "./dates.ts"
import { COMMERCIAL_CATEGORIES, KM_PER_MILE, STATUTORY_WARRANTY } from "./rates.ts"

export type BuyerType = "individual" | "body_corporate" | "trader" | "employee"
export type OdometerUnit = "km" | "miles"

export interface WarrantyInput {
  builtDate: string | null       // "Built" plate, "YYYY-MM" or "YYYY-MM-DD"
  complianceDate: string | null  // used when there is no built date
  saleDate: IsoDate
  odometer: number
  odometerUnit: OdometerUnit
  category: string | null        // compliance plate category, e.g. "MA", "NA"
  isMotorcycle: boolean
  buyerType: BuyerType
  buyerHeldThreeMonths: boolean
  publicAuction: boolean
}

export interface WarrantyDecision {
  applies: boolean
  reasons: string[]
}

export function toKm(reading: number, unit: OdometerUnit): number {
  return unit === "miles" ? reading * KM_PER_MILE : reading
}

export function isCommercialVehicle(category: string | null): boolean {
  return !!category && (COMMERCIAL_CATEGORIES as readonly string[]).includes(category.toUpperCase())
}

// Motor Car Traders Act s 54(1), (5), (7), (8).
export function statutoryWarranty(input: WarrantyInput): WarrantyDecision {
  const reasons: string[] = []
  const dateSource = input.builtDate || input.complianceDate

  if (!dateSource) {
    return { applies: false, reasons: ["Build date and compliance date are both missing, so eligibility cannot be decided"] }
  }
  const made = manufactureDate(dateSource)
  if (made < addYears(input.saleDate, -STATUTORY_WARRANTY.maxAgeYears)) {
    reasons.push(`Manufactured ${made}, more than ${STATUTORY_WARRANTY.maxAgeYears} years before sale (s 54(1)(a))`)
  }
  if (toKm(input.odometer, input.odometerUnit) >= STATUTORY_WARRANTY.maxKmExclusive) {
    reasons.push("Driven 160,000 km or more (s 54(1)(b))")
  }
  if (isCommercialVehicle(input.category)) reasons.push("Commercial vehicle (s 54(5)(a))")
  if (input.buyerType === "trader") reasons.push("Sold to a motor car trader (s 54(5)(b))")
  if (input.buyerHeldThreeMonths) reasons.push("Buyer had the car for 3 months or more before sale (s 54(5)(c))")
  if (input.isMotorcycle) reasons.push("Motorcycle (s 54(5)(d))")
  if (input.buyerType === "employee") reasons.push("Sold to an employee (s 54(5)(e))")
  if (input.publicAuction) reasons.push("Public auction on behalf of the owner (s 54(7))")

  return { applies: reasons.length === 0, reasons }
}

export interface WarrantyPeriod {
  endsOn: IsoDate
  endsAtKm: number
}

// s 54(2B) and (3): the earlier of 5,000 km or 3 months from the day after
// delivery, with days the trader holds the car for warranty work added back.
// The end date is counted inclusively, which never cuts the buyer short.
export function warrantyPeriod(deliveredOn: IsoDate, deliveryOdometerKm: number, daysHeldForRepair = 0): WarrantyPeriod {
  const start = addDays(deliveredOn, 1)
  return {
    endsOn: addDays(addMonths(start, STATUTORY_WARRANTY.months), daysHeldForRepair),
    endsAtKm: deliveryOdometerKm + STATUTORY_WARRANTY.km,
  }
}
