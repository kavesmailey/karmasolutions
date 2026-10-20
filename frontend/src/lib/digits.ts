const PERSIAN_DIGITS = "۰۱۲۳۴۵۶۷۸۹"
const ARABIC_DIGITS = "٠١٢٣٤٥٦٧٨٩"

export function toEnglishDigits(value: string): string {
  let result = ""

  for (const char of value) {
    const persianIndex = PERSIAN_DIGITS.indexOf(char)
    if (persianIndex !== -1) {
      result += String(persianIndex)
      continue
    }

    const arabicIndex = ARABIC_DIGITS.indexOf(char)
    if (arabicIndex !== -1) {
      result += String(arabicIndex)
      continue
    }

    result += char
  }

  return result
}
