"use client"

import { useMemo, useState } from "react"
import { X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  type Brand,
  brandSearchKey,
  findExactBrand,
  findSimilarBrands,
  normalizeBrandName,
} from "@/lib/brand-names"

export type OfferingBrand =
  | { kind: "existing"; id: string; label: string }
  | { kind: "new"; name_fa: string; name_en: string }

export type Offering = {
  category_id: string
  category_label: string
  brand: OfferingBrand
}

export type Category = {
  id: string
  name: string
  parent_id: string | null
  slug: string
}

type OfferingPickerProps = {
  brands: Brand[]
  categories: Category[]
  offerings: Offering[]
  onChange: (offerings: Offering[]) => void
}

function brandLabel(brand: Brand): string {
  if (brand.name_fa && brand.name_en) {
    return `${brand.name_fa} (${brand.name_en})`
  }
  return brand.name_fa ?? brand.name_en ?? ""
}

function offeringBrandLabel(brand: OfferingBrand): string {
  if (brand.kind === "existing") {
    return brand.label
  }
  return [brand.name_fa, brand.name_en].filter(Boolean).join(" / ")
}

function sameBrand(a: OfferingBrand, b: OfferingBrand): boolean {
  if (a.kind === "existing" && b.kind === "existing") {
    return a.id === b.id
  }
  if (a.kind === "new" && b.kind === "new") {
    return (
      brandSearchKey(a.name_fa) === brandSearchKey(b.name_fa) &&
      brandSearchKey(a.name_en) === brandSearchKey(b.name_en)
    )
  }
  return false
}

export function OfferingPicker({
  brands,
  categories,
  offerings,
  onChange,
}: OfferingPickerProps) {
  const [panelOpen, setPanelOpen] = useState(false)
  const [step, setStep] = useState<"brand" | "category">("brand")
  const [newNameFa, setNewNameFa] = useState("")
  const [newNameEn, setNewNameEn] = useState("")
  const [pendingBrand, setPendingBrand] = useState<OfferingBrand | null>(null)
  const [mainCategoryId, setMainCategoryId] = useState("")
  const [subCategoryId, setSubCategoryId] = useState("")
  const [panelError, setPanelError] = useState<string | null>(null)

  const mainCategories = useMemo(
    () => categories.filter((c) => c.parent_id === null),
    [categories],
  )

  const subCategories = useMemo(
    () =>
      mainCategoryId
        ? categories.filter((c) => c.parent_id === mainCategoryId)
        : [],
    [categories, mainCategoryId],
  )

  const mainCategoryLabels = useMemo(
    () => Object.fromEntries(mainCategories.map((c) => [c.id, c.name])),
    [mainCategories],
  )

  const subCategoryLabels = useMemo(
    () => Object.fromEntries(subCategories.map((c) => [c.id, c.name])),
    [subCategories],
  )

  const selectedExistingIds = useMemo(
    () =>
      new Set(
        offerings
          .map((offering) => offering.brand)
          .filter((brand) => brand.kind === "existing")
          .map((brand) => brand.id),
      ),
    [offerings],
  )

  const similarBrands = useMemo(() => {
    const queries = [newNameFa, newNameEn]
      .map((value) => normalizeBrandName(value))
      .filter((value) => value !== "")

    const matches = queries.flatMap((query) =>
      findSimilarBrands(query, brands, 5),
    )

    const unique = new Map<string, Brand>()
    for (const brand of matches) {
      if (!selectedExistingIds.has(brand.id)) {
        unique.set(brand.id, brand)
      }
    }

    return [...unique.values()].slice(0, 5)
  }, [newNameFa, newNameEn, brands, selectedExistingIds])

  function openPanel() {
    setPanelError(null)
    setStep("brand")
    setPanelOpen(true)
  }

  function closePanel() {
    setPanelOpen(false)
    setStep("brand")
    setNewNameFa("")
    setNewNameEn("")
    setPendingBrand(null)
    setMainCategoryId("")
    setSubCategoryId("")
    setPanelError(null)
  }

  function selectExistingBrand(brand: Brand) {
    setPendingBrand({ kind: "existing", id: brand.id, label: brandLabel(brand) })
    setPanelError(null)
    setStep("category")
  }

  function handleBrandNext() {
    const nameFa = normalizeBrandName(newNameFa)
    const nameEn = normalizeBrandName(newNameEn)

    if (!nameFa && !nameEn) {
      setPanelError("حداقل یکی از دو نام برند را وارد کنید.")
      return
    }

    if (findExactBrand(nameFa, nameEn, brands)) {
      setPanelError(
        "این برند قبلاً ثبت شده است؛ از فهرست برندهای مشابه آن را انتخاب کنید.",
      )
      return
    }

    setPendingBrand({ kind: "new", name_fa: nameFa, name_en: nameEn })
    setPanelError(null)
    setStep("category")
  }

  function handleMainCategoryChange(value: string) {
    setMainCategoryId(value)
    setSubCategoryId("")
  }

  function handleSave() {
    if (!pendingBrand || !subCategoryId) {
      return
    }

    const sub = categories.find((c) => c.id === subCategoryId)
    if (!sub) {
      return
    }

    const duplicate = offerings.some(
      (offering) =>
        offering.category_id === sub.id &&
        sameBrand(offering.brand, pendingBrand),
    )
    if (duplicate) {
      setPanelError("این ترکیب قبلاً اضافه شده است.")
      return
    }

    onChange([
      ...offerings,
      {
        category_id: sub.id,
        category_label: sub.name,
        brand: pendingBrand,
      },
    ])
    closePanel()
  }

  function removeOffering(index: number) {
    onChange(offerings.filter((_, i) => i !== index))
  }

  return (
    <div className="space-y-3">
      <Label>دسته‌بندی و برند</Label>

      {offerings.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          هنوز برند و دسته‌بندی‌ای اضافه نشده است.
        </p>
      ) : (
        <div className="flex flex-wrap gap-2">
          {offerings.map((offering, index) => (
            <Badge key={index} variant="secondary">
              {offering.category_label} — {offeringBrandLabel(offering.brand)}
              <button
                type="button"
                onClick={() => removeOffering(index)}
                className="ms-1 rounded-full outline-none hover:opacity-70"
                aria-label="حذف"
              >
                <X className="size-3" />
              </button>
            </Badge>
          ))}
        </div>
      )}

      {!panelOpen && (
        <div className="space-y-1">
          <Button type="button" variant="outline" onClick={openPanel}>
            افزودن برند و دسته‌بندی
          </Button>
          <p className="text-sm text-muted-foreground">
            اگر برند ندارید، نام شرکت خود را به‌عنوان برند وارد کنید.
          </p>
        </div>
      )}

      {panelOpen && step === "brand" && (
        <div className="space-y-3 rounded-md border p-3">
          <div className="space-y-2">
            <Label htmlFor="offering-brand-name-fa">نام فارسی</Label>
            <Input
              id="offering-brand-name-fa"
              value={newNameFa}
              onChange={(e) => setNewNameFa(e.target.value)}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="offering-brand-name-en">نام انگلیسی</Label>
            <Input
              id="offering-brand-name-en"
              value={newNameEn}
              onChange={(e) => setNewNameEn(e.target.value)}
            />
          </div>

          <p className="text-sm text-muted-foreground">
            وارد کردن یکی از دو نام الزامی است؛ ولی بهتر است هر دو را وارد کنید
            تا در جستجو بهتر پیدا شود.
          </p>

          {similarBrands.length > 0 && (
            <div className="space-y-1 rounded-md bg-foreground/5 p-2">
              <p className="text-sm font-medium">برندهای مشابه</p>
              <p className="text-sm text-muted-foreground">
                اگر برند شما در این فهرست است، آن را انتخاب کنید.
              </p>
              {similarBrands.map((brand) => (
                <button
                  key={brand.id}
                  type="button"
                  onClick={() => selectExistingBrand(brand)}
                  className="block w-full rounded-md px-2 py-1 text-start text-sm hover:bg-accent"
                >
                  {brandLabel(brand)}
                </button>
              ))}
            </div>
          )}

          {panelError && <p className="text-sm text-destructive">{panelError}</p>}

          <div className="flex gap-2">
            <Button type="button" onClick={handleBrandNext}>
              بعدی
            </Button>
            <Button type="button" variant="outline" onClick={closePanel}>
              انصراف
            </Button>
          </div>
        </div>
      )}

      {panelOpen && step === "category" && (
        <div className="space-y-3 rounded-md border p-3">
          <Select
            value={mainCategoryId}
            onValueChange={(value) => handleMainCategoryChange(value ?? "")}
          >
            <SelectTrigger className="w-full">
              <SelectValue
                placeholder="دسته‌بندی اصلی"
                labels={mainCategoryLabels}
              />
            </SelectTrigger>
            <SelectContent>
              {mainCategories.map((main) => (
                <SelectItem key={main.id} value={main.id}>
                  {main.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select
            value={subCategoryId}
            onValueChange={(value) => setSubCategoryId(value ?? "")}
            disabled={!mainCategoryId}
          >
            <SelectTrigger className="w-full">
              <SelectValue placeholder="زیردسته" labels={subCategoryLabels} />
            </SelectTrigger>
            <SelectContent>
              {subCategories.map((sub) => (
                <SelectItem key={sub.id} value={sub.id}>
                  {sub.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {panelError && <p className="text-sm text-destructive">{panelError}</p>}

          <div className="flex gap-2">
            <Button
              type="button"
              onClick={handleSave}
              disabled={!subCategoryId}
            >
              ذخیره
            </Button>
            <Button type="button" variant="outline" onClick={closePanel}>
              انصراف
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
