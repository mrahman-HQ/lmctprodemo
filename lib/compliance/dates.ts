// Calendar dates are "YYYY-MM-DD" strings, read as days in Melbourne.

export type IsoDate = string

const DAY_MS = 86_400_000

function toUtc(date: IsoDate): Date {
  const [y, m, d] = date.split("-").map(Number)
  return new Date(Date.UTC(y, m - 1, d))
}

function fromUtc(date: Date): IsoDate {
  return date.toISOString().slice(0, 10)
}

export function addDays(date: IsoDate, days: number): IsoDate {
  return fromUtc(new Date(toUtc(date).getTime() + days * DAY_MS))
}

export function addMonths(date: IsoDate, months: number): IsoDate {
  const d = toUtc(date)
  const target = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + months, 1))
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate()
  target.setUTCDate(Math.min(d.getUTCDate(), lastDay))
  return fromUtc(target)
}

export function addYears(date: IsoDate, years: number): IsoDate {
  return addMonths(date, years * 12)
}

export function daysBetween(from: IsoDate, to: IsoDate): number {
  return Math.round((toUtc(to).getTime() - toUtc(from).getTime()) / DAY_MS)
}

export function weekday(date: IsoDate): number {
  return toUtc(date).getUTCDay()
}

export function melbourneToday(now: Date = new Date()): IsoDate {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Melbourne" }).format(now)
}

// Motor Car Traders Act s 54(9): a build date giving only month and year
// is taken to be the first day of the following month.
export function manufactureDate(built: string): IsoDate {
  if (/^\d{4}-\d{2}$/.test(built)) return addMonths(`${built}-01`, 1)
  if (/^\d{4}-\d{2}-\d{2}$/.test(built)) return built
  throw new Error(`Unreadable build date: ${built}`)
}
