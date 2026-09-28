"use client"

import { useMemo, useState } from "react"
import { X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import {
  type Brand,
  brandSearchKey,
  findExactBrand,
  findSimilarBrands,
  normalizeBrandName,
} from "@/lib/brand-names"

export type SelectedBrand =
  | { kind: "existing"; id: string; label: string }
  | { kind: "new"; name_fa: string; name_en: string }

type BrandPickerProps = {
  brands: Brand[]
  selected: SelectedBrand[]
  onChange: (brands: SelectedBrand[]) => void
}

function brandLabel(brand: Brand): string {
  if (brand.name_fa && brand.name_en) {
    return `${brand.name_fa} (${brand.name_en})`
  }
  return brand.name_fa ?? brand.name_en ?? ""
}

function isAsciiOnly(value: string): boolean {
  return /^[\x00-\x7F]*$/.test(value)
}

export function BrandPicker({ brands, selected, onChange }: BrandPickerProps) {
  const [query, setQuery] = useState("")
  const [panelOpen, setPanelOpen] = useState(false)
  const [newNameFa, setNewNameFa] = useState("")
  const [newNameEn, setNewNameEn] = useState("")
  const [panelError, setPanelError] = useState<string | null>(null)

  const selectedExistingIds = useMemo(
    () =>
      new Set(
        selected
          .filter((brand) => brand.kind === "existing")
          .map((brand) => brand.id),
      ),
    [selected],
  )

  const searchResults = useMemo(() => {
    if (!query.trim()) {
      return []
    }
    return findSimilarBrands(query, brands, 8).filter(
      (brand) => !selectedExistingIds.has(brand.id),
    )
  }, [query, brands, selectedExistingIds])

  const hasExactMatch = useMemo(
    () => Boolean(findExactBrand(query, query, brands)),
    [query, brands],
  )

  const similarBrands = useMemo(() => {
    const typed = newNameFa.trim() || newNameEn.trim()
    if (!typed) {
      return []
    }
    return findSimilarBrands(typed, brands, 5)
  }, [newNameFa, newNameEn, brands])

  function addExistingBrand(brand: Brand) {
    onChange([
      ...selected,
      { kind: "existing", id: brand.id, label: brandLabel(brand) },
    ])
    setQuery("")
  }

  function openNewBrandPanel(prefill: string) {
    setPanelError(null)
    if (prefill && isAsciiOnly(prefill)) {
      setNewNameEn(prefill)
      setNewNameFa("")
    } else {
      setNewNameFa(prefill)
      setNewNameEn("")
    }
    setPanelOpen(true)
  }

  function closeNewBrandPanel() {
    setPanelOpen(false)
    setNewNameFa("")
    setNewNameEn("")
    setPanelError(null)
  }

  function handleAddNewBrand() {
    const nameFa = normalizeBrandName(newNameFa)
    const nameEn = normalizeBrandName(newNameEn)

    if (!nameFa && !nameEn) {
      setPanelError("حداقل یکی از دو نام برند را وارد کنید.")
      return
    }

    if (findExactBrand(nameFa, nameEn, brands)) {
      setPanelError(
        "این برند قبلاً ثبت شده است؛ از نتایج جستجو آن را انتخاب کنید.",
      )
      return
    }

    const alreadySelected = selected.some(
      (brand) =>
        brand.kind === "new" &&
        ((nameFa && brandSearchKey(brand.name_fa) === brandSearchKey(nameFa)) ||
          (nameEn && brandSearchKey(brand.name_en) === brandSearchKey(nameEn))),
    )
    if (alreadySelected) {
      setPanelError("این برند قبلاً به لیست اضافه شده است.")
      return
    }

    onChange([...selected, { kind: "new", name_fa: nameFa, name_en: nameEn }])
    closeNewBrandPanel()
  }

  function removeBrand(index: number) {
    onChange(selected.filter((_, i) => i !== index))
  }

  return (
    <div className="space-y-3">
      <Label>برندها</Label>

      <Input
        placeholder="جستجوی برند (فارسی یا انگلیسی)"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />

      {query.trim() && (
        <div className="space-y-1">
          {searchResults.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              برند مشابهی پیدا نشد.
            </p>
          ) : (
            searchResults.map((brand) => (
              <button
                key={brand.id}
                type="button"
                onClick={() => addExistingBrand(brand)}
                className="block w-full rounded-md px-2 py-1 text-start text-sm hover:bg-accent"
              >
                {brandLabel(brand)}
              </button>
            ))
          )}

          {!hasExactMatch && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => openNewBrandPanel(query.trim())}
            >
              افزودن «{query.trim()}» به‌عنوان برند جدید
            </Button>
          )}
        </div>
      )}

      <Button
        type="button"
        variant="outline"
        onClick={() => openNewBrandPanel("")}
      >
        برند جدید
      </Button>

      {panelOpen && (
        <div className="space-y-3 rounded-md border p-3">
          <div className="space-y-2">
            <Label htmlFor="brand-name-fa">نام فارسی</Label>
            <Input
              id="brand-name-fa"
              value={newNameFa}
              onChange={(e) => setNewNameFa(e.target.value)}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="brand-name-en">نام انگلیسی</Label>
            <Input
              id="brand-name-en"
              value={newNameEn}
              onChange={(e) => setNewNameEn(e.target.value)}
            />
          </div>

          <p className="text-sm text-muted-foreground">
            وارد کردن یکی از دو نام الزامی است؛ ولی بهتر است هر دو را وارد کنید
            تا در جستجو بهتر پیدا شود.
          </p>

          {similarBrands.length > 0 && (
            <div className="space-y-1">
              <p className="text-sm font-medium">برندهای مشابه</p>
              {similarBrands.map((brand) => (
                <button
                  key={brand.id}
                  type="button"
                  onClick={() => {
                    addExistingBrand(brand)
                    closeNewBrandPanel()
                  }}
                  className="block w-full rounded-md px-2 py-1 text-start text-sm hover:bg-accent"
                >
                  {brandLabel(brand)}
                </button>
              ))}
            </div>
          )}

          {panelError && <p className="text-sm text-red-600">{panelError}</p>}

          <div className="flex gap-2">
            <Button type="button" onClick={handleAddNewBrand}>
              افزودن
            </Button>
            <Button type="button" variant="outline" onClick={closeNewBrandPanel}>
              انصراف
            </Button>
          </div>
        </div>
      )}

      {selected.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          هنوز برندی اضافه نشده است.
        </p>
      ) : (
        <div className="flex flex-wrap gap-2">
          {selected.map((brand, index) => (
            <Badge key={index} variant="secondary">
              {brand.kind === "existing"
                ? brand.label
                : [brand.name_fa, brand.name_en].filter(Boolean).join(" / ")}
              {brand.kind === "new" && (
                <span className="ms-1 text-xs opacity-70">جدید</span>
              )}
              <button
                type="button"
                onClick={() => removeBrand(index)}
                className="ms-1 rounded-full outline-none hover:opacity-70"
                aria-label="حذف برند"
              >
                <X className="size-3" />
              </button>
            </Badge>
          ))}
        </div>
      )}
    </div>
  )
}
