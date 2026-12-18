import type { IsoDate } from "./dates.ts"

// Amounts change every 1 July. Add a new entry rather than editing an old one,
// so a deal is always priced with the rates in force on its own date.
export interface RateSet {
  effectiveFrom: IsoDate
  penaltyUnit: number
  transferFeeRetail: number
  transferFeeToDealer: number
  duty: {
    flatRatePer200: number
    passengerBands: { upTo: number; ratePer200: number }[]
  }
  sources: string[]
}

export const RATE_SETS: RateSet[] = [
  {
    effectiveFrom: "2026-07-01",
    penaltyUnit: 209.1,
    transferFeeRetail: 47.5,
    transferFeeToDealer: 24.2,
    duty: {
      flatRatePer200: 8.4,
      passengerBands: [
        { upTo: 80_809, ratePer200: 8.4 },
        { upTo: 100_000, ratePer200: 10.4 },
        { upTo: 150_000, ratePer200: 14 },
        { upTo: Infinity, ratePer200: 18 },
      ],
    },
    sources: [
      "sro.vic.gov.au/motor-vehicle-duty-current-rates (updated 13 Nov 2026)",
      "Victoria Government Gazette S234, 5 May 2026 (penalty unit)",
      "vicroads.vic.gov.au transfer fees 2026-27",
    ],
  },
]

export function ratesOn(date: IsoDate): RateSet {
  const set = [...RATE_SETS].reverse().find(r => r.effectiveFrom <= date)
  if (!set) throw new Error(`No rates recorded for ${date}`)
  return set
}

export const STATUTORY_WARRANTY = {
  maxAgeYears: 10,
  maxKmExclusive: 160_000,
  months: 3,
  km: 5_000,
} as const

export const COMMERCIAL_CATEGORIES = ["MD", "ME", "NA", "NB", "NC"] as const

export const KM_PER_MILE = 1.609344
