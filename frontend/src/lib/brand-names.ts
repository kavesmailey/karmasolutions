export type Brand = {
  id: string
  name_fa: string | null
  name_en: string | null
}

export function normalizeBrandName(value: string): string {
  return value
    .trim()
    .replace(/\s+/g, " ")
    .replace(/ي/g, "ی")
    .replace(/ك/g, "ک")
}

export function brandSearchKey(value: string): string {
  return normalizeBrandName(value).replace(/\u200c/g, "").toLowerCase()
}

export function findSimilarBrands(
  query: string,
  brands: Brand[],
  limit: number,
): Brand[] {
  const queryKey = brandSearchKey(query)
  if (!queryKey) {
    return []
  }

  const matches = brands.filter((brand) => {
    const faKey = brandSearchKey(brand.name_fa ?? "")
    const enKey = brandSearchKey(brand.name_en ?? "")
    return (
      faKey.includes(queryKey) ||
      enKey.includes(queryKey) ||
      faKey.split(" ").some((word) => word.startsWith(queryKey)) ||
      enKey.split(" ").some((word) => word.startsWith(queryKey))
    )
  })

  const isPrefixMatch = (brand: Brand) =>
    brandSearchKey(brand.name_fa ?? "").startsWith(queryKey) ||
    brandSearchKey(brand.name_en ?? "").startsWith(queryKey)

  return matches
    .sort((a, b) => Number(isPrefixMatch(b)) - Number(isPrefixMatch(a)))
    .slice(0, limit)
}

export function findExactBrand(
  name_fa: string,
  name_en: string,
  brands: Brand[],
): Brand | undefined {
  const faKey = brandSearchKey(name_fa)
  const enKey = brandSearchKey(name_en)

  return brands.find((brand) => {
    if (faKey && brandSearchKey(brand.name_fa ?? "") === faKey) {
      return true
    }
    if (enKey && brandSearchKey(brand.name_en ?? "") === enKey) {
      return true
    }
    return false
  })
}
