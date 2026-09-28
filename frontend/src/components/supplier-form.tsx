"use client"

import { useMemo, useState, useTransition } from "react"
import { X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Badge } from "@/components/ui/badge"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { BrandPicker, type SelectedBrand } from "@/components/brand-picker"
import type { Brand } from "@/lib/brand-names"
import { createSupplier } from "@/app/dashboard/suppliers/new/actions"

export type Category = {
  id: string
  name: string
  parent_id: string | null
  slug: string
}

type SelectedCategory = {
  id: string
  name: string
  mainName: string
}

type SupplierFormProps = {
  categories: Category[]
  brands: Brand[]
  userId: string
}

export function SupplierForm({ categories, brands }: SupplierFormProps) {
  const [name, setName] = useState("")
  const [description, setDescription] = useState("")
  const [phone, setPhone] = useState("")
  const [email, setEmail] = useState("")
  const [website, setWebsite] = useState("")
  const [address, setAddress] = useState("")
  const [selectedCategories, setSelectedCategories] = useState<
    SelectedCategory[]
  >([])
  const [selectedBrands, setSelectedBrands] = useState<SelectedBrand[]>([])
  const [mainCategoryId, setMainCategoryId] = useState<string>("")
  const [subCategoryId, setSubCategoryId] = useState<string>("")
  const [categoryError, setCategoryError] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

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

  function handleMainCategoryChange(value: string) {
    setMainCategoryId(value)
    setSubCategoryId("")
  }

  function handleAddCategory() {
    if (!mainCategoryId || !subCategoryId) {
      return
    }

    const sub = categories.find((c) => c.id === subCategoryId)
    const main = categories.find((c) => c.id === mainCategoryId)
    if (!sub || !main) {
      return
    }

    setSelectedCategories((prev) => {
      if (prev.some((c) => c.id === sub.id)) {
        return prev
      }
      return [...prev, { id: sub.id, name: sub.name, mainName: main.name }]
    })

    setMainCategoryId("")
    setSubCategoryId("")
    setCategoryError(null)
  }

  function handleRemoveCategory(id: string) {
    setSelectedCategories((prev) => prev.filter((c) => c.id !== id))
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError(null)

    if (selectedCategories.length === 0) {
      setCategoryError("لطفاً حداقل یک دسته‌بندی اضافه کنید.")
      return
    }

    setCategoryError(null)

    startTransition(async () => {
      const result = await createSupplier({
        name,
        description,
        phone,
        email,
        website,
        address,
        categoryIds: selectedCategories.map((c) => c.id),
        brands: selectedBrands,
      })

      if (result?.error) {
        setError(result.error)
      }
    })
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>تأمین‌کننده جدید</CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="space-y-2">
            <Label htmlFor="name">نام</Label>
            <Input
              id="name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="description">توضیحات</Label>
            <Textarea
              id="description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="phone">تلفن</Label>
              <Input
                id="phone"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="email">ایمیل</Label>
              <Input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="website">وبسایت</Label>
              <Input
                id="website"
                value={website}
                onChange={(e) => setWebsite(e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="address">آدرس</Label>
              <Input
                id="address"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-3">
            <Label>دسته‌بندیها</Label>

            <div className="flex flex-col gap-2">
              <Select
                value={mainCategoryId}
                onValueChange={handleMainCategoryChange}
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
                onValueChange={setSubCategoryId}
                disabled={!mainCategoryId}
              >
                <SelectTrigger className="w-full">
                  <SelectValue
                    placeholder="زیردسته"
                    labels={subCategoryLabels}
                  />
                </SelectTrigger>
                <SelectContent>
                  {subCategories.map((sub) => (
                    <SelectItem key={sub.id} value={sub.id}>
                      {sub.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Button
                type="button"
                variant="outline"
                onClick={handleAddCategory}
                disabled={!mainCategoryId || !subCategoryId}
                className="w-full"
              >
                افزودن
              </Button>
            </div>

            {selectedCategories.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                هنوز دسته‌بندیای اضافه نشده است.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {selectedCategories.map((category) => (
                  <Badge key={category.id} variant="secondary">
                    {category.mainName} / {category.name}
                    <button
                      type="button"
                      onClick={() => handleRemoveCategory(category.id)}
                      className="ms-1 rounded-full outline-none hover:opacity-70"
                      aria-label={`حذف ${category.name}`}
                    >
                      <X className="size-3" />
                    </button>
                  </Badge>
                ))}
              </div>
            )}

            {categoryError && (
              <p className="text-sm text-red-600">{categoryError}</p>
            )}
          </div>

          <BrandPicker
            brands={brands}
            selected={selectedBrands}
            onChange={setSelectedBrands}
          />

          {error && <p className="text-sm text-red-600">{error}</p>}

          <Button type="submit" disabled={isPending}>
            {isPending ? "در حال ایجاد…" : "ایجاد تأمین‌کننده"}
          </Button>
        </form>
      </CardContent>
    </Card>
  )
}
