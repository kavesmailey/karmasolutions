import Link from "next/link"
import { notFound, redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import { getCurrentUserWithRole } from "@/lib/auth"
import { Button } from "@/components/ui/button"
import { StatusBadge } from "@/components/status-badge"
import { SupplierDocuments } from "@/components/supplier-documents"
import { SupplierDecisionActions } from "@/components/supplier-decision-actions"
import { SupplierStatusActions } from "@/components/supplier-status-actions"
import {
  SupplierForm,
  type SupplierFormInitialValues,
} from "@/components/supplier-form"
import type { SupplierStatus } from "@/lib/supplier-status"

type SupplierOffering = {
  category_id: string
  brand_id: string
  created_at: string
  categories: { name: string } | null
  brands: { name_fa: string | null; name_en: string | null } | null
}

type SupplierLocation = {
  kind: string
  address: string | null
  phone: string | null
  created_at: string
}

type SupplierContact = {
  role: string
  full_name: string
  phone: string | null
  created_at: string
}

type SupplierLogin = {
  login_phone: string | null
  login_email: string | null
}

function brandLabel(brand: {
  name_fa: string | null
  name_en: string | null
}): string {
  if (brand.name_fa && brand.name_en) {
    return `${brand.name_fa} (${brand.name_en})`
  }
  return brand.name_fa ?? brand.name_en ?? ""
}

export default async function EditSupplierPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params

  const currentUser = await getCurrentUserWithRole()

  if (!currentUser) {
    redirect("/login")
  }

  if (currentUser.role !== "admin") {
    redirect(`/dashboard/suppliers/${id}`)
  }

  const supabase = await createClient()

  const { data: supplier, error } = await supabase
    .from("suppliers")
    .select(
      "*, supplier_offerings(category_id, brand_id, created_at, categories(name), brands(name_fa, name_en)), supplier_locations(kind, address, phone, created_at), supplier_contacts(role, full_name, phone, created_at), supplier_logins(login_phone, login_email)",
    )
    .eq("id", id)
    .maybeSingle()

  if (error) {
    throw new Error(error.message)
  }

  if (!supplier) {
    notFound()
  }

  const { data: categories } = await supabase
    .from("categories")
    .select("id, name, parent_id, slug")
    .order("parent_id", { ascending: true })
    .order("name", { ascending: true })

  const { data: brands } = await supabase
    .from("brands")
    .select("id, name_fa, name_en")
    .order("name_fa", { ascending: true })

  const rawLogins = supplier.supplier_logins as unknown as
    | SupplierLogin
    | SupplierLogin[]
    | null
  const login = Array.isArray(rawLogins) ? (rawLogins[0] ?? null) : rawLogins

  const offerings: SupplierOffering[] = (
    (supplier.supplier_offerings as unknown as SupplierOffering[] | null) ?? []
  )
    .slice()
    .sort((a, b) => a.created_at.localeCompare(b.created_at))

  const locations: SupplierLocation[] = (
    (supplier.supplier_locations as unknown as SupplierLocation[] | null) ?? []
  )
    .slice()
    .sort((a, b) => a.created_at.localeCompare(b.created_at))

  const contacts: SupplierContact[] = (
    (supplier.supplier_contacts as unknown as SupplierContact[] | null) ?? []
  )
    .slice()
    .sort((a, b) => a.created_at.localeCompare(b.created_at))

  const headOffice = locations.find(
    (location) => location.kind === "head_office",
  )
  const factories = locations.filter((location) => location.kind === "factory")

  const ceo = contacts.find((contact) => contact.role === "ceo")
  const boardMembers = contacts.filter(
    (contact) => contact.role === "board_member",
  )
  const salesManagers = contacts.filter(
    (contact) => contact.role === "sales_manager",
  )
  const technicalManagers = contacts.filter(
    (contact) => contact.role === "technical_manager",
  )

  const initialValues: SupplierFormInitialValues = {
    name: supplier.name ?? "",
    description: supplier.description ?? "",
    email: supplier.email ?? "",
    website: supplier.website ?? "",
    activityTypes: (supplier.activity_types as string[] | null) ?? [],
    registrationNumber: supplier.registration_number ?? "",
    registrationYear:
      supplier.registration_year !== null
        ? String(supplier.registration_year)
        : "",
    nationalId: supplier.national_id ?? "",
    headOfficeAddress: headOffice?.address ?? "",
    headOfficePhone: headOffice?.phone ?? "",
    ceoName: ceo?.full_name ?? "",
    ceoPhone: ceo?.phone ?? "",
    boardMembers: boardMembers.map((contact) => ({
      fullName: contact.full_name,
      phone: contact.phone ?? "",
    })),
    salesManagers: salesManagers.map((contact) => ({
      fullName: contact.full_name,
      phone: contact.phone ?? "",
    })),
    technicalManagers: technicalManagers.map((contact) => ({
      fullName: contact.full_name,
      phone: contact.phone ?? "",
    })),
    factories: factories.map((factory) => ({
      address: factory.address ?? "",
      phone: factory.phone ?? "",
    })),
    offerings: offerings.map((offering) => ({
      category_id: offering.category_id,
      category_label: offering.categories?.name ?? "",
      brand: {
        kind: "existing",
        id: offering.brand_id,
        label: offering.brands ? brandLabel(offering.brands) : "",
      },
    })),
    loginPhone: login?.login_phone ?? "",
    loginEmail: login?.login_email ?? "",
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6 p-6">
      <Button
        variant="outline"
        nativeButton={false}
        render={<Link href={`/dashboard/suppliers/${id}`} />}
      >
        بازگشت به جزئیات
      </Button>

      <div className="space-y-3 rounded-xl border bg-card p-6">
        <h3 className="font-heading text-base font-bold">وضعیت</h3>
        <StatusBadge status={supplier.status} />
        {supplier.status === "pending_review" && (
          <SupplierDecisionActions supplierId={id} />
        )}
        {(supplier.status === "published" ||
          supplier.status === "needs_revision" ||
          supplier.status === "inactive") && (
          <SupplierStatusActions
            supplierId={id}
            currentStatus={supplier.status as SupplierStatus}
          />
        )}
        <p className="text-sm text-muted-foreground">
          تغییر وضعیت جدا از ذخیره‌ی فرم انجام می‌شود و بلافاصله اعمال می‌شود.
        </p>
      </div>

      <SupplierForm
        key={id}
        mode="edit"
        supplierId={id}
        categories={categories ?? []}
        brands={brands ?? []}
        userId={currentUser.userId}
        isAdmin
        initialValues={initialValues}
      />

      <div className="space-y-3 rounded-xl border bg-card p-6">
        <h3 className="font-heading text-base font-bold">مدارک</h3>
        <SupplierDocuments supplierId={id} role="admin" />
        <p className="text-sm text-muted-foreground">
          مدارک جدا از ذخیره‌ی فرم ثبت می‌شوند و بلافاصله اعمال می‌شوند.
        </p>
      </div>
    </div>
  )
}
