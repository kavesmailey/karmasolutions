import Link from "next/link"
import { redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import { getCurrentUserWithRole } from "@/lib/auth"
import { Button } from "@/components/ui/button"
import {
  SupplierForm,
  type SupplierFormInitialValues,
} from "@/components/supplier-form"

type Offering = {
  category_id: string
  brand_id: string
  created_at: string
  categories: { name: string } | null
  brands: { name_fa: string | null; name_en: string | null } | null
}

type Location = {
  kind: string
  address: string | null
  phone: string | null
  created_at: string
}

type Contact = {
  role: string
  full_name: string
  phone: string | null
  created_at: string
}

function brandLabel(brand: { name_fa: string | null; name_en: string | null }) {
  if (brand.name_fa && brand.name_en) {
    return `${brand.name_fa} (${brand.name_en})`
  }
  return brand.name_fa ?? brand.name_en ?? ""
}

const byCreated = <T extends { created_at: string }>(rows: T[]) =>
  rows.slice().sort((a, b) => a.created_at.localeCompare(b.created_at))

export default async function EditMyCompanyPage() {
  const currentUser = await getCurrentUserWithRole()

  if (!currentUser) {
    redirect("/vendor")
  }
  if (currentUser.role !== "vendor") {
    redirect("/dashboard")
  }

  const supabase = await createClient()

  // RLS returns only this vendor's own company.
  const { data: suppliers, error } = await supabase
    .from("suppliers")
    .select(
      "*, supplier_offerings(category_id, brand_id, created_at, categories(name), brands(name_fa, name_en)), supplier_locations(kind, address, phone, created_at), supplier_contacts(role, full_name, phone, created_at)",
    )
    .limit(1)

  if (error) {
    throw new Error(error.message)
  }

  const supplier = suppliers?.[0]
  if (!supplier) {
    redirect("/dashboard/register")
  }
  if (supplier.status === "inactive") {
    redirect("/dashboard/my-company")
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

  const offerings = byCreated(
    (supplier.supplier_offerings as unknown as Offering[] | null) ?? [],
  )
  const locations = byCreated(
    (supplier.supplier_locations as unknown as Location[] | null) ?? [],
  )
  const contacts = byCreated(
    (supplier.supplier_contacts as unknown as Contact[] | null) ?? [],
  )

  const headOffice = locations.find((l) => l.kind === "head_office")
  const factories = locations.filter((l) => l.kind === "factory")
  const ceo = contacts.find((c) => c.role === "ceo")
  const personRows = (role: string) =>
    contacts
      .filter((c) => c.role === role)
      .map((c) => ({ fullName: c.full_name, phone: c.phone ?? "" }))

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
    boardMembers: personRows("board_member"),
    salesManagers: personRows("sales_manager"),
    technicalManagers: personRows("technical_manager"),
    factories: factories.map((f) => ({
      address: f.address ?? "",
      phone: f.phone ?? "",
    })),
    offerings: offerings.map((o) => ({
      category_id: o.category_id,
      category_label: o.categories?.name ?? "",
      brand: {
        kind: "existing" as const,
        id: o.brand_id,
        label: o.brands ? brandLabel(o.brands) : "",
      },
    })),
    loginPhone: "",
    loginEmail: "",
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6 p-6">
      <Button
        variant="outline"
        nativeButton={false}
        render={<Link href="/dashboard/my-company" />}
      >
        بازگشت به اطلاعات من
      </Button>

      <SupplierForm
        key={supplier.id}
        mode="vendor-edit"
        supplierId={supplier.id}
        categories={categories ?? []}
        brands={brands ?? []}
        userId={currentUser.userId}
        isAdmin={false}
        initialValues={initialValues}
      />
    </div>
  )
}
