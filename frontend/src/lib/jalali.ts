import { toEnglishDigits } from "@/lib/digits"

const PARTS = new Intl.DateTimeFormat("en-US-u-ca-persian", {
  year: "numeric",
  month: "numeric",
  day: "numeric",
  timeZone: "UTC",
})

const DAY_MS = 24 * 60 * 60 * 1000

function jalaliParts(date: Date) {
  const parts = PARTS.formatToParts(date)
  const read = (type: string) =>
    Number(parts.find((part) => part.type === type)?.value)
  return { year: read("year"), month: read("month"), day: read("day") }
}

// "YYYY-MM-DD" (Gregorian) for a Jalali date, or null if that date does not exist.
export function jalaliToIso(year: number, month: number, day: number): string | null {
  const dayOfYear = (month <= 6 ? (month - 1) * 31 : (month - 1) * 30 + 6) + day - 1
  // 1 Farvardin is around 21 March; search a few days around the estimate.
  const estimate = Date.UTC(year + 621, 2, 21) + dayOfYear * DAY_MS

  for (let offset = -3; offset <= 3; offset++) {
    const date = new Date(estimate + offset * DAY_MS)
    const found = jalaliParts(date)
    if (found.year === year && found.month === month && found.day === day) {
      return date.toISOString().slice(0, 10)
    }
  }
  return null
}

export function formatJalali(isoDate: string): string {
  return new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  }).format(new Date(isoDate))
}

// Accepts "1406/03/15" (Persian digits too). Empty means no expiry.
export function parseExpiry(value: string): { iso: string | null } | null {
  const text = toEnglishDigits(value.trim())
  if (!text) {
    return { iso: null }
  }
  const match = /^(1[34]\d{2})\/(\d{1,2})\/(\d{1,2})$/.exec(text)
  if (!match) {
    return null
  }
  const iso = jalaliToIso(Number(match[1]), Number(match[2]), Number(match[3]))
  return iso ? { iso } : null
}
