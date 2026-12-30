import Link from "next/link"
import { redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import { getCurrentUserWithRole } from "@/lib/auth"
import { StatusBadge } from "@/components/status-badge"
import { SupplierDocuments } from "@/components/supplier-documents"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"

const ACTIVITY_LABELS: Record<string, string> = {
  production: "تولید",
  supply: "تأمین",
}

const CONTACT_LABELS: Record<string, string> = {
  ceo: "مدیرعامل",
  board_member: "عضو هیئت‌مدیره",
  sales_manager: "مدیر فروش",
  technical_manager: "مدیر فنی",
}

const STATUS_NOTES: Record<string, string> = {
  pending_review:
    "اطلاعات شما در انتظار بررسی ادمین است. تا زمان تأیید، شرکت شما برای بازدیدکنندگان نمایش داده نمی‌شود.",
  published: "شرکت شما تأیید و منتشر شده است.",
  rejected: "اطلاعات شما نیاز به اصلاح دارد. دلیل را در پایین ببینید.",
  needs_revision: "اطلاعات شما نیاز به اصلاح دارد. دلیل را در پایین ببینید.",
  inactive: "شرکت شما فعلاً غیرفعال است.",
}

type Offering = {
  categories: { name: string } | null
  brands: { name_fa: string | null; name_en: string | null } | null
}

function brandLabel(brand: { name_fa: string | null; name_en: string | null }) {
  if (brand.name_fa && brand.name_en) {
    return `${brand.name_fa} (${brand.name_en})`
  }
  return brand.name_fa ?? brand.name_en ?? ""
}

function Field({ label, value }: { label: string; value?: string | null }) {
  return (
    <div className="space-y-1">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="text-sm">
        {value && value.trim() ? value : "\u2014"}
      </p>
    </div>
  )
}

export default async function MyCompanyPage() {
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
      "*, rejection_reason, supplier_offerings(categories(name), brands(name_fa, name_en)), supplier_locations(kind, address, phone, created_at), supplier_contacts(role, full_name, phone, created_at)",
    )
    .limit(1)

  if (error) {
    throw new Error(error.message)
  }

  const supplier = suppliers?.[0]
  if (!supplier) {
    redirect("/dashboard/register")
  }

  const offerings = (supplier.supplier_offerings ?? []) as Offering[]
  const byCategory = new Map<string, string[]>()
  for (const offering of offerings) {
    const category = offering.categories?.name ?? ""
    const brand = offering.brands ? brandLabel(offering.brands) : ""
    if (!category && !brand) {
      continue
    }
    const list = byCategory.get(category) ?? []
    if (brand && !list.includes(brand)) {
      list.push(brand)
    }
    byCategory.set(category, list)
  }

  const locations = (supplier.supplier_locations ?? []) as {
    kind: string
    address: string | null
    phone: string | null
  }[]
  const contacts = (supplier.supplier_contacts ?? []) as {
    role: string
    full_name: string
    phone: string | null
  }[]
  const activityTypes = ((supplier.activity_types ?? []) as string[])
    .map((type) => ACTIVITY_LABELS[type] ?? type)
    .join("، ")

  // "rejected" keeps its reason in rejection_reason; "needs_revision" and
  // "inactive" keep it in status_reason.
  const reason: string | null =
    supplier.status === "rejected"
      ? supplier.rejection_reason
      : supplier.status === "needs_revision" || supplier.status === "inactive"
        ? supplier.status_reason
        : null

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <CardTitle className="text-xl">{supplier.name}</CardTitle>
            <StatusBadge status={supplier.status} />
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-muted-foreground">
            {STATUS_NOTES[supplier.status] ?? ""}
          </p>
          {supplier.status !== "inactive" && (
            <Button
              variant="outline"
              nativeButton={false}
              render={<Link href="/dashboard/my-company/edit" />}
            >
              ویرایش اطلاعات
            </Button>
          )}

          {reason && (
            <p className="rounded-md border border-destructive bg-destructive-soft p-3 text-sm text-foreground">
              دلیل: {reason}
            </p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>اطلاعات پایه</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <Field label="شناسه تأمین‌کننده" value={supplier.vendor_id} />
          <Field label="حیطه فعالیت" value={activityTypes} />
          <Field label="شناسه ملی" value={supplier.national_id} />
          <Field label="شماره ثبت" value={supplier.registration_number} />
          <Field
            label="سال ثبت"
            value={supplier.registration_year?.toString()}
          />
          <Field label="ایمیل شرکت" value={supplier.email} />
          <Field label="وب‌سایت" value={supplier.website} />
          <div className="sm:col-span-2">
            <Field label="توضیحات" value={supplier.description} />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>دسته‌بندی و برند</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {byCategory.size === 0 ? (
            <p className="text-sm text-muted-foreground">موردی ثبت نشده است.</p>
          ) : (
            Array.from(byCategory.entries()).map(([category, brands]) => (
              <div key={category} className="text-sm">
                <span className="font-medium">{category}</span>
                {brands.length > 0 && (
                  <span className="text-muted-foreground">
                    {" "}
                    — {brands.join("، ")}
                  </span>
                )}
              </div>
            ))
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>ارتباط</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {locations.length === 0 ? (
            <p className="text-sm text-muted-foreground">موردی ثبت نشده است.</p>
          ) : (
            locations.map((location, index) => (
              <div key={index} className="text-sm">
                <span className="font-medium">
                  {location.kind === "head_office" ? "دفتر مرکزی" : "کارخانه"}
                </span>
                <span className="text-muted-foreground">
                  {" "}
                  — {location.address || "\u2014"}
                  {location.phone ? ` | ${location.phone}` : ""}
                </span>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>افراد</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {contacts.length === 0 ? (
            <p className="text-sm text-muted-foreground">موردی ثبت نشده است.</p>
          ) : (
            contacts.map((contact, index) => (
              <div key={index} className="text-sm">
                <span className="font-medium">
                  {CONTACT_LABELS[contact.role] ?? contact.role}
                </span>
                <span className="text-muted-foreground">
                  {" "}
                  — {contact.full_name}
                  {contact.phone ? ` | ${contact.phone}` : ""}
                </span>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      <Card id="documents">
        <CardHeader>
          <CardTitle>مدارک</CardTitle>
        </CardHeader>
        <CardContent>
          <SupplierDocuments supplierId={supplier.id} role="vendor" />
        </CardContent>
      </Card>
    </div>
  )
}
