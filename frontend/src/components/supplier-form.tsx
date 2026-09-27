"use client"

import { useMemo, useState, useTransition } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { createSupplier } from "@/app/dashboard/suppliers/new/actions"

export type Category = {
  id: string
  name: string
  parent_id: string | null
  slug: string
}

type SupplierFormProps = {
  categories: Category[]
  userId: string
}

export function SupplierForm({ categories }: SupplierFormProps) {
  const [name, setName] = useState("")
  const [description, setDescription] = useState("")
  const [phone, setPhone] = useState("")
  const [email, setEmail] = useState("")
  const [website, setWebsite] = useState("")
  const [address, setAddress] = useState("")
  const [selectedCategoryIds, setSelectedCategoryIds] = useState<string[]>([])
  const [filter, setFilter] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  // Main categories (no parent) and their subcategories.
  const groups = useMemo(() => {
    const mains = categories.filter((c) => c.parent_id === null)
    const subs = categories.filter((c) => c.parent_id !== null)

    return mains.map((main) => ({
      main,
      subs: subs.filter((sub) => sub.parent_id === main.id),
    }))
  }, [categories])

  const normalizedFilter = filter.trim().toLowerCase()

  function toggleCategory(id: string) {
    setSelectedCategoryIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    )
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError(null)

    startTransition(async () => {
      const result = await createSupplier({
        name,
        description,
        phone,
        email,
        website,
        address,
        categoryIds: selectedCategoryIds,
      })

      if (result?.error) {
        setError(result.error)
      }
    })
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>New supplier</CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="space-y-2">
            <Label htmlFor="name">Name</Label>
            <Input
              id="name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="description">Description</Label>
            <Textarea
              id="description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="phone">Phone</Label>
              <Input
                id="phone"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="website">Website</Label>
              <Input
                id="website"
                value={website}
                onChange={(e) => setWebsite(e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="address">Address</Label>
              <Input
                id="address"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-3">
            <Label>Categories</Label>
            <Input
              placeholder="Filter categories…"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            />

            <div className="space-y-4">
              {groups.map(({ main, subs }) => {
                const visibleSubs = normalizedFilter
                  ? subs.filter((sub) =>
                      sub.name.toLowerCase().includes(normalizedFilter),
                    )
                  : subs

                if (visibleSubs.length === 0) {
                  return null
                }

                return (
                  <div key={main.id} className="space-y-2">
                    <p className="text-sm font-medium">{main.name}</p>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {visibleSubs.map((sub) => (
                        <label
                          key={sub.id}
                          className="flex items-center gap-2 text-sm"
                        >
                          <Checkbox
                            checked={selectedCategoryIds.includes(sub.id)}
                            onCheckedChange={() => toggleCategory(sub.id)}
                          />
                          {sub.name}
                        </label>
                      ))}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>

          {error && <p className="text-sm text-red-600">{error}</p>}

          <Button type="submit" disabled={isPending}>
            {isPending ? "Creating…" : "Create supplier"}
          </Button>
        </form>
      </CardContent>
    </Card>
  )
}
