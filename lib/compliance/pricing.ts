import type { IsoDate } from "./dates.ts"
import { ratesOn } from "./rates.ts"

export type DutyClass = "passenger" | "green_passenger" | "non_passenger"

// Duties Act 2000 (Vic) ch 9: the rate for the value's band applies to the
// whole value, charged per $200 or part of $200.
export function motorVehicleDuty(dutiableValue: number, dutyClass: DutyClass, on: IsoDate): number {
  if (dutiableValue <= 0) return 0
  const { duty } = ratesOn(on)
  const blocks = Math.ceil(dutiableValue / 200)
  const rate = dutyClass === "passenger"
    ? duty.passengerBands.find(b => dutiableValue <= b.upTo)!.ratePer200
    : duty.flatRatePer200
  return Math.round(blocks * rate * 100) / 100
}

export interface DriveAwayBreakdown {
  cashPrice: number
  duty: number
  transferFee: number
  registration: number
  driveAway: number
}

// Form 4 item C is the cash price; item D is the single price including all
// fees and duties. Both come from here so the notice and every ad agree.
export function driveAwayPrice(
  cashPrice: number,
  dutyClass: DutyClass,
  on: IsoDate,
  registration = 0,
): DriveAwayBreakdown {
  const duty = motorVehicleDuty(cashPrice, dutyClass, on)
  const transferFee = ratesOn(on).transferFeeRetail
  const driveAway = Math.round((cashPrice + duty + transferFee + registration) * 100) / 100
  return { cashPrice, duty, transferFee, registration, driveAway }
}
