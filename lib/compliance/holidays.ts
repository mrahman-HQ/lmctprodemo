import { addDays, weekday, type IsoDate } from "./dates.ts"

// Victorian public holidays from business.vic.gov.au (read 18 December 2026).
// Melbourne Cup is listed even though some country councils swap it for a
// local day: counting it lengthens cooling-off, which is the safe side.
// The AFL Grand Final eve is announced each year; until it is, the last
// Friday of September is treated as uncertain.
const HOLIDAYS: Record<number, IsoDate[]> = {
  2026: [
    "2026-01-01", "2026-01-26", "2026-03-09", "2026-04-03", "2026-04-04",
    "2026-04-05", "2026-04-06", "2026-04-25", "2026-06-08", "2026-09-25",
    "2026-11-03", "2026-12-25", "2026-12-26", "2026-12-28",
  ],
  2027: [
    "2027-01-01", "2027-01-26", "2027-03-08", "2027-03-26", "2027-03-27",
    "2027-03-28", "2027-03-29", "2027-04-25", "2027-06-14", "2027-11-02",
    "2027-12-25", "2027-12-26", "2027-12-27", "2027-12-28",
  ],
  2028: [
    "2028-01-01", "2028-01-03", "2028-01-26", "2028-03-13", "2028-04-14",
    "2028-04-15", "2028-04-16", "2028-04-17", "2028-04-25", "2028-06-12",
    "2028-11-07", "2028-12-25", "2028-12-26",
  ],
}

const GRAND_FINAL_EVE_KNOWN = new Set([2026])

export function isKnownYear(year: number): boolean {
  return year in HOLIDAYS
}

export function isPublicHoliday(date: IsoDate): boolean {
  return HOLIDAYS[Number(date.slice(0, 4))]?.includes(date) ?? false
}

export function isUncertainDay(date: IsoDate): boolean {
  const year = Number(date.slice(0, 4))
  if (!isKnownYear(year)) return true
  if (GRAND_FINAL_EVE_KNOWN.has(year)) return false
  return weekday(date) === 5 && date.slice(5, 7) === "09" && addDays(date, 7).slice(5, 7) === "10"
}

export function isClearDay(date: IsoDate): boolean {
  const day = weekday(date)
  return day !== 0 && day !== 6 && !isPublicHoliday(date)
}
