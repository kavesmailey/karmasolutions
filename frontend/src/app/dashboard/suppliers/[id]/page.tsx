import Link from "next/link"
import { notFound } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { StatusBadge } from "@/components/status-badge"
import { SupplierDecisionActions } from "@/components/supplier-decision-actions"
import { SupplierStatusActions } from "@/components/supplier-status-actions"
import { SupplierHistory } from "@/components/supplier-history"
import { SupplierDocuments } from "@/components/supplier-documents"
import type { SupplierStatus } from "@/lib/supplier-status"

type SupplierOffering = {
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
  auth_user_id: string | null
}

type SupplierDirectoryDetail = {
  id: string
  vendor_id: string
  name: string
}

type SupplierDirectoryOffering = {
  category_name: string | null
  brand_name_fa: string | null
  brand_name_en: string | null
}

const NO_ROLE_MESSAGE =
  "حساب شما هنوز نقشی ندارد. لطفاً با مدیر سامانه تماس بگیرید."

const ACTIVITY_LABELS: Record<string, string> = {
  production: "تولید",
  supply: "تأمین",
}

function formatDate(value: string): string {
  return new Intl.DateTimeFormat("fa-IR", {
    year: "numeric",
    month: "long",
    day: "numeric",
  }).format(new Date(value))
}

function brandLabel(brand: { name_fa: string | null; name_en: string | null }): string {
  if (brand.name_fa && brand.name_en) {
    return `${brand.name_fa} (${brand.name_en})`
  }
  return brand.name_fa ?? brand.name_en ?? ""
}

export default async function SupplierDetailPage({
  params,
  searchParams,
}: PageProps<"/dashboard/suppliers/[id]">) {
  const { id } = await params
  const { from, tab } = await searchParams
  const supabase = await createClient()

  const back =
    from === "home"
      ? { href: "/dashboard", label: "بازگشت به اعلان‌ها" }
      : { href: "/dashboard/suppliers", label: "بازگشت به لیست" }

  const {
    data: { user },
  } = await supabase.auth.getUser()

  const { data: roleRow } = user
    ? await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", user.id)
        .maybeSingle()
    : { data: null }

  const role = roleRow?.role ?? null

  if (role !== "admin" && role !== "editor" && role !== "viewer") {
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        <Button variant="outline" nativeButton={false} render={<Link href={back.href} />}>
          {back.label}
        </Button>
        <p className="py-12 text-center text-sm text-muted-foreground">
          {NO_ROLE_MESSAGE}
        </p>
      </div>
    )
  }

  if (role === "viewer") {
    const { data: directorySupplier, error: directoryError } = await supabase
      .from("supplier_directory")
      .select("id, vendor_id, name")
      .eq("id", id)
      .maybeSingle()

    if (directoryError) {
      throw new Error(directoryError.message)
    }

    if (!directorySupplier) {
      notFound()
    }

    const { data: directoryOfferings, error: offeringsError } = await supabase
      .from("supplier_directory_offerings")
      .select("category_name, brand_name_fa, brand_name_en")
      .eq("supplier_id", id)

    if (offeringsError) {
      throw new Error(offeringsError.message)
    }

    const viewerSupplier = directorySupplier as unknown as SupplierDirectoryDetail
    const viewerOfferings = (directoryOfferings ??
      []) as unknown as SupplierDirectoryOffering[]

    const viewerOfferingLabels = viewerOfferings.map((offering) => {
      const categoryName = offering.category_name ?? ""
      const brand = brandLabel({
        name_fa: offering.brand_name_fa,
        name_en: offering.brand_name_en,
      })
      return `${categoryName} — ${brand}`
    })

    return (
      <div className="mx-auto max-w-2xl space-y-4 rounded-xl border bg-card p-6">
        <div className="flex items-center justify-between">
          <Button variant="outline" nativeButton={false} render={<Link href={back.href} />}>
            {back.label}
          </Button>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>{viewerSupplier.name}</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-6">
              <section className="space-y-4">
                <h3 className="font-heading text-base font-bold">اطلاعات پایه</h3>
                <dl className="grid grid-cols-[10rem_1fr] gap-x-6 gap-y-5 text-sm">
                  <dt className="font-medium text-muted-foreground">شناسه</dt>
                  <dd>
                    <span dir="ltr" className="font-mono">
                      {viewerSupplier.vendor_id}
                    </span>
                  </dd>
                </dl>
              </section>

              <section className="space-y-4 border-t pt-6">
                <h3 className="font-heading text-base font-bold">دسته‌بندی و برند</h3>
                <dl className="grid grid-cols-[10rem_1fr] gap-x-6 gap-y-5 text-sm">
                  <dt className="font-medium text-muted-foreground">دسته‌بندی و برند</dt>
                  <dd>
                    {viewerOfferingLabels.length > 0 ? (
                      <ul className="space-y-1">
                        {viewerOfferingLabels.map((offering, index) => (
                          <li key={index}>{offering}</li>
                        ))}
                      </ul>
                    ) : (
                      "—"
                    )}
                  </dd>
                </dl>
              </section>
            </div>
          </CardContent>
        </Card>
      </div>
    )
  }

  const { data: supplier, error } = await supabase
    .from("suppliers")
    .select(
      "*, rejection_reason, supplier_offerings(categories(name), brands(name_fa, name_en)), supplier_locations(kind, address, phone, created_at), supplier_contacts(role, full_name, phone, created_at), supplier_logins(login_phone, login_email, auth_user_id)",
    )
    .eq("id", id)
    .maybeSingle()

  if (error) {
    throw new Error(error.message)
  }

  if (!supplier) {
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        <Button variant="outline" nativeButton={false} render={<Link href={back.href} />}>
          {back.label}
        </Button>
        <p className="py-12 text-center text-sm text-muted-foreground">
          تامین‌کننده یافت نشد.
        </p>
      </div>
    )
  }

  const canSeePeople = role === "admin" || role === "editor"

  const isAdmin = role === "admin"

  const showTabs = role === "admin" || role === "editor"

  let historyCount = 0
  if (showTabs) {
    const { count } = await supabase
      .from("supplier_change_log")
      .select("id", { count: "exact", head: true })
      .eq("supplier_id", id)
    historyCount = count ?? 0
  }

  const detailsHref = from ? `?from=${from}` : "?"
  const historyHref = from ? `?from=${from}&tab=history` : "?tab=history"
  const isHistoryTab = tab === "history"

  const rawLogin = supplier.supplier_logins as unknown as
    | SupplierLogin
    | SupplierLogin[]
    | null
  const login = Array.isArray(rawLogin) ? (rawLogin[0] ?? null) : rawLogin

  const canDecide =
    role === "admin" && supplier.status === "pending_review"

  const canChangeStatus =
    role === "admin" &&
    (supplier.status === "published" ||
      supplier.status === "needs_revision" ||
      supplier.status === "inactive")

  const offerings: string[] = (
    supplier.supplier_offerings as unknown as SupplierOffering[]
  ).map((offering) => {
    const categoryName = offering.categories?.name ?? ""
    const brand = offering.brands ? brandLabel(offering.brands) : ""
    return `${categoryName} — ${brand}`
  })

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

  const headOffice = locations.find((location) => location.kind === "head_office")
  const factories = locations.filter((location) => location.kind === "factory")

  const ceo = contacts.find((contact) => contact.role === "ceo")
  const boardMembers = contacts.filter((contact) => contact.role === "board_member")
  const salesManagers = contacts.filter((contact) => contact.role === "sales_manager")
  const technicalManagers = contacts.filter(
    (contact) => contact.role === "technical_manager",
  )

  const activityLabel = (
    (supplier.activity_types as string[] | null) ?? []
  )
    .map((activity) => ACTIVITY_LABELS[activity] ?? activity)
    .join("، ")

  return (
    <div className="mx-auto max-w-2xl space-y-4 rounded-xl border bg-card p-6">
      <div className="flex items-center justify-between">
        <Button variant="outline" nativeButton={false} render={<Link href={back.href} />}>
          {back.label}
        </Button>
        {isAdmin && (
          <Button
            nativeButton={false}
            render={<Link href={`/dashboard/suppliers/${supplier.id}/edit`} />}
          >
            ویرایش
          </Button>
        )}
      </div>

      {showTabs && (
        <div className="mb-6 flex gap-8 border-b">
          <Link
            href={detailsHref}
            className={`-mb-px border-b-2 px-4 py-3 text-base transition-colors ${
              isHistoryTab
                ? "border-transparent text-muted-foreground hover:text-foreground"
                : "border-primary font-semibold text-foreground"
            }`}
          >
            اطلاعات
          </Link>
          <Link
            href={historyHref}
            className={`-mb-px border-b-2 px-4 py-3 text-base transition-colors ${
              isHistoryTab
                ? "border-primary font-semibold text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            تاریخچه ({historyCount})
          </Link>
        </div>
      )}

      {showTabs && isHistoryTab ? (
        <SupplierHistory supplierId={id} />
      ) : (
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <CardTitle>{supplier.name}</CardTitle>
          <div className="flex flex-col items-end gap-1">
            <StatusBadge status={supplier.status} />
            {supplier.status === "rejected" && (
              <p className="text-sm text-muted-foreground">
                دلیل رد: {supplier.rejection_reason}
              </p>
            )}
            {(supplier.status === "needs_revision" ||
              supplier.status === "inactive") && (
              <p className="text-sm text-muted-foreground">
                دلیل: {supplier.status_reason}
              </p>
            )}
          </div>
        </CardHeader>
        <CardContent>
          <div className="space-y-6">
            <section className="space-y-4 border-t pt-6 first:border-t-0 first:pt-0">
              <h3 className="font-heading text-base font-bold">اطلاعات پایه</h3>
              <dl className="grid grid-cols-[10rem_1fr] gap-x-6 gap-y-5 text-sm">
                <dt className="font-medium text-muted-foreground">شناسه</dt>
                <dd>
                  <span dir="ltr" className="font-mono">
                    {supplier.vendor_id}
                  </span>
                </dd>

                <dt className="font-medium text-muted-foreground">توضیحات</dt>
                <dd>{supplier.description || "—"}</dd>

                <dt className="font-medium text-muted-foreground">حیطه فعالیت</dt>
                <dd>{activityLabel || "—"}</dd>

                <dt className="font-medium text-muted-foreground">ایمیل</dt>
                <dd>{supplier.email || "—"}</dd>

                <dt className="font-medium text-muted-foreground">وبسایت</dt>
                <dd>{supplier.website || "—"}</dd>

                <dt className="font-medium text-muted-foreground">تاریخ ثبت</dt>
                <dd>{formatDate(supplier.created_at)}</dd>
              </dl>
            </section>

            <section className="space-y-4 border-t pt-6 first:border-t-0 first:pt-0">
              <h3 className="font-heading text-base font-bold">اطلاعات ثبتی</h3>
              <dl className="grid grid-cols-[10rem_1fr] gap-x-6 gap-y-5 text-sm">
                <dt className="font-medium text-muted-foreground">شماره ثبت</dt>
                <dd>
                  {supplier.registration_number ? (
                    <span dir="ltr">{supplier.registration_number}</span>
                  ) : (
                    "—"
                  )}
                </dd>

                <dt className="font-medium text-muted-foreground">سال ثبت</dt>
                <dd>{supplier.registration_year || "—"}</dd>

                <dt className="font-medium text-muted-foreground">شناسه ملی</dt>
                <dd>
                  {supplier.national_id ? (
                    <span dir="ltr">{supplier.national_id}</span>
                  ) : (
                    "—"
                  )}
                </dd>
              </dl>
            </section>

            <section className="space-y-4 border-t pt-6 first:border-t-0 first:pt-0">
              <h3 className="font-heading text-base font-bold">دسته‌بندی و برند</h3>
              <dl className="grid grid-cols-[10rem_1fr] gap-x-6 gap-y-5 text-sm">
                <dt className="font-medium text-muted-foreground">دسته‌بندی و برند</dt>
                <dd>
                  {offerings.length > 0 ? (
                    <ul className="space-y-1">
                      {offerings.map((offering, index) => (
                        <li key={index}>{offering}</li>
                      ))}
                    </ul>
                  ) : (
                    "—"
                  )}
                </dd>
              </dl>
            </section>

            <section className="space-y-4 border-t pt-6 first:border-t-0 first:pt-0">
              <h3 className="font-heading text-base font-bold">ارتباط</h3>
              <dl className="grid grid-cols-[10rem_1fr] gap-x-6 gap-y-5 text-sm">
                <dt className="font-medium text-muted-foreground">دفتر مرکزی</dt>
                <dd>
                  {headOffice ? (
                    <>
                      <div>{headOffice.address || "—"}</div>
                      {headOffice.phone && (
                        <div>
                          <span dir="ltr">{headOffice.phone}</span>
                        </div>
                      )}
                    </>
                  ) : (
                    "—"
                  )}
                </dd>

                <dt className="font-medium text-muted-foreground">کارخانه‌ها</dt>
                <dd>
                  {factories.length > 0 ? (
                    <ul className="space-y-1">
                      {factories.map((factory, index) => (
                        <li key={index}>
                          {factory.address || "—"}
                          {factory.phone && (
                            <>
                              {" — "}
                              <span dir="ltr">{factory.phone}</span>
                            </>
                          )}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    "—"
                  )}
                </dd>
              </dl>
            </section>

            {canSeePeople && (
              <section className="space-y-4 border-t pt-6 first:border-t-0 first:pt-0">
                <h3 className="font-heading text-base font-bold">افراد</h3>
                <dl className="grid grid-cols-[10rem_1fr] gap-x-6 gap-y-5 text-sm">
                  <dt className="font-medium text-muted-foreground">مدیرعامل</dt>
                  <dd>
                    {ceo ? (
                      <>
                        {ceo.full_name}
                        {ceo.phone && (
                          <>
                            {" — "}
                            <span dir="ltr">{ceo.phone}</span>
                          </>
                        )}
                      </>
                    ) : (
                      "—"
                    )}
                  </dd>

                  <dt className="font-medium text-muted-foreground">اعضای هیئت‌مدیره</dt>
                  <dd>
                    {boardMembers.length > 0 ? (
                      <ul className="space-y-1">
                        {boardMembers.map((contact, index) => (
                          <li key={index}>
                            {contact.full_name}
                            {contact.phone && (
                              <>
                                {" — "}
                                <span dir="ltr">{contact.phone}</span>
                              </>
                            )}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      "—"
                    )}
                  </dd>

                  <dt className="font-medium text-muted-foreground">مدیران فروش</dt>
                  <dd>
                    {salesManagers.length > 0 ? (
                      <ul className="space-y-1">
                        {salesManagers.map((contact, index) => (
                          <li key={index}>
                            {contact.full_name}
                            {contact.phone && (
                              <>
                                {" — "}
                                <span dir="ltr">{contact.phone}</span>
                              </>
                            )}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      "—"
                    )}
                  </dd>

                  <dt className="font-medium text-muted-foreground">مدیران فنی</dt>
                  <dd>
                    {technicalManagers.length > 0 ? (
                      <ul className="space-y-1">
                        {technicalManagers.map((contact, index) => (
                          <li key={index}>
                            {contact.full_name}
                            {contact.phone && (
                              <>
                                {" — "}
                                <span dir="ltr">{contact.phone}</span>
                              </>
                            )}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      "—"
                    )}
                  </dd>
                </dl>
              </section>
            )}

            {isAdmin && (
              <section className="space-y-4 border-t pt-6 first:border-t-0 first:pt-0">
                <h3 className="font-heading text-base font-bold">اطلاعات ورود</h3>
                <dl className="grid grid-cols-[10rem_1fr] gap-x-6 gap-y-5 text-sm">
                  <dt className="font-medium text-muted-foreground">موبایل ورود</dt>
                  <dd>
                    {login?.login_phone ? (
                      <span dir="ltr">{login.login_phone}</span>
                    ) : (
                      "—"
                    )}
                  </dd>

                  <dt className="font-medium text-muted-foreground">ایمیل ورود</dt>
                  <dd>
                    {login?.login_email ? (
                      <span dir="ltr">{login.login_email}</span>
                    ) : (
                      "—"
                    )}
                  </dd>

                  <dt className="font-medium text-muted-foreground">حساب کاربری</dt>
                  <dd>{login?.auth_user_id ? "متصل شده" : "هنوز وارد نشده"}</dd>
                </dl>
              </section>
            )}

            {canSeePeople && (
              <section id="documents" className="space-y-4 border-t pt-6">
                <h3 className="font-heading text-base font-bold">مدارک</h3>
                <SupplierDocuments supplierId={supplier.id} role={isAdmin ? "admin" : "editor"} />
              </section>
            )}
          </div>
          {canDecide && (
            <div className="mt-6 w-full border-t pt-4">
              <SupplierDecisionActions supplierId={supplier.id} />
            </div>
          )}
          {canChangeStatus && (
            <div className="mt-6 w-full border-t pt-4">
              <SupplierStatusActions
                supplierId={supplier.id}
                currentStatus={supplier.status as SupplierStatus}
              />
            </div>
          )}
        </CardContent>
      </Card>
      )}
    </div>
  )
}
