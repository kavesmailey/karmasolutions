"use client"

import { useState, useTransition } from "react"
import { Button, buttonVariants } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  OfferingPicker,
  type Category,
  type Offering,
} from "@/components/offering-picker"
import type { Brand } from "@/lib/brand-names"
import { createSupplier } from "@/app/dashboard/suppliers/new/actions"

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
  const [offerings, setOfferings] = useState<Offering[]>([])
  const [offeringError, setOfferingError] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError(null)

    if (offerings.length === 0) {
      setOfferingError("لطفاً حداقل یک برند و دسته‌بندی اضافه کنید.")
      return
    }

    setOfferingError(null)

    startTransition(async () => {
      const result = await createSupplier({
        name,
        description,
        phone,
        email,
        website,
        address,
        offerings,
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

          <OfferingPicker
            brands={brands}
            categories={categories}
            offerings={offerings}
            onChange={setOfferings}
          />

          {offeringError && (
            <p className="text-sm text-red-600">{offeringError}</p>
          )}

          {error && <p className="text-sm text-red-600">{error}</p>}

          <Button
            type="submit"
            render={<button type="submit" />}
            disabled={isPending}
          >
            {isPending ? "در حال ایجاد…" : "ایجاد تأمین‌کننده"}
          </Button>
        </form>
      </CardContent>
    </Card>
  )
}
