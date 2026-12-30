"use client"

import { useEffect, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { PendingDocuments, type PendingDocument } from "@/components/pending-documents"
import { prepareFile, uploadDocument } from "@/lib/upload-document"
import { parseExpiry } from "@/lib/jalali"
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
import {
  PersonListField,
  type PersonRow,
} from "@/components/person-list-field"
import {
  FactoryListField,
  type FactoryRow,
} from "@/components/factory-list-field"
import {
  createSupplier,
  type SupplierFormField,
} from "@/app/dashboard/suppliers/new/actions"
import { updateSupplier } from "@/app/dashboard/suppliers/edit-actions"
import { registerSupplier } from "@/app/dashboard/register/actions"
import { updateMySupplier } from "@/app/dashboard/my-company/edit/actions"
import { FormError } from "@/components/form-error"
import { toEnglishDigits } from "@/lib/digits"

type FormField = SupplierFormField | "email" | "offerings"

export type SupplierFormInitialValues = {
  name: string
  description: string
  email: string
  website: string
  activityTypes: string[]
  registrationNumber: string
  registrationYear: string
  nationalId: string
  headOfficeAddress: string
  headOfficePhone: string
  ceoName: string
  ceoPhone: string
  boardMembers: PersonRow[]
  salesManagers: PersonRow[]
  technicalManagers: PersonRow[]
  factories: FactoryRow[]
  offerings: Offering[]
  loginPhone: string
  loginEmail: string
}

type SupplierFormProps = {
  categories: Category[]
  brands: Brand[]
  userId: string
  isAdmin: boolean
  mode?: "create" | "edit" | "register" | "vendor-edit"
  verifiedPhone?: string
  supplierId?: string
  initialValues?: SupplierFormInitialValues
}

export function SupplierForm({
  categories,
  brands,
  isAdmin,
  mode,
  verifiedPhone,
  supplierId,
  initialValues,
}: SupplierFormProps) {
  const isEdit = mode === "edit" && Boolean(supplierId)
  const isRegister = mode === "register"
  const isVendorEdit = mode === "vendor-edit"
  const canAttach = isRegister || (isAdmin && !isEdit && !isVendorEdit)
  const router = useRouter()
  const [documents, setDocuments] = useState<PendingDocument[]>([])
  // set when the company was saved but a document was not: no second submit
  const [savedPath, setSavedPath] = useState<string | null>(null)
  // a vendor cannot change what is already filled in
  const lock = (initial?: string) =>
    isVendorEdit && Boolean(initial && initial.trim())
  const lockActivity =
    isVendorEdit && (initialValues?.activityTypes.length ?? 0) > 0
  const [name, setName] = useState(initialValues?.name ?? "")
  const [description, setDescription] = useState(
    initialValues?.description ?? "",
  )
  const [email, setEmail] = useState(initialValues?.email ?? "")
  const [website, setWebsite] = useState(initialValues?.website ?? "")
  const [activityTypes, setActivityTypes] = useState<string[]>(
    initialValues?.activityTypes ?? [],
  )
  const [registrationNumber, setRegistrationNumber] = useState(
    initialValues?.registrationNumber ?? "",
  )
  const [registrationYear, setRegistrationYear] = useState(
    initialValues?.registrationYear ?? "",
  )
  const [nationalId, setNationalId] = useState(
    initialValues?.nationalId ?? "",
  )
  const [headOfficeAddress, setHeadOfficeAddress] = useState(
    initialValues?.headOfficeAddress ?? "",
  )
  const [headOfficePhone, setHeadOfficePhone] = useState(
    initialValues?.headOfficePhone ?? "",
  )
  const [ceoName, setCeoName] = useState(initialValues?.ceoName ?? "")
  const [ceoPhone, setCeoPhone] = useState(initialValues?.ceoPhone ?? "")
  const [boardMembers, setBoardMembers] = useState<PersonRow[]>(
    initialValues?.boardMembers ?? [],
  )
  const [salesManagers, setSalesManagers] = useState<PersonRow[]>(
    initialValues?.salesManagers ?? [],
  )
  const [technicalManagers, setTechnicalManagers] = useState<PersonRow[]>(
    initialValues?.technicalManagers ?? [],
  )
  const [factories, setFactories] = useState<FactoryRow[]>(
    initialValues?.factories ?? [],
  )
  const [offerings, setOfferings] = useState<Offering[]>(
    initialValues?.offerings ?? [],
  )
  const [loginPhone, setLoginPhone] = useState(
    initialValues?.loginPhone ?? "",
  )
  const [loginEmail, setLoginEmail] = useState(
    initialValues?.loginEmail ?? "",
  )
  const [offeringError, setOfferingError] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [errorField, setErrorField] = useState<FormField | null>(null)
  const [isPending, startTransition] = useTransition()

  useEffect(() => {
    if (!error && !offeringError) return
    if (!errorField) return
    const ids: Record<FormField, string> = {
      name: "name",
      email: "email",
      registrationYear: "registrationYear",
      nationalId: "nationalId",
      contacts: "people-section",
      locations: "locations-section",
      offerings: "offerings-section",
      loginPhone: "loginPhone",
      loginEmail: "loginEmail",
    }
    const id = ids[errorField]
    const element = document.getElementById(id)
    element?.scrollIntoView({ behavior: "smooth", block: "center" })
    if (element instanceof HTMLInputElement) element.focus({ preventScroll: true })
  }, [error, offeringError, errorField])

  function fieldClass(field: FormField) {
    return errorField === field
      ? "border-destructive focus-visible:ring-destructive/30"
      : undefined
  }

  function clearErrorField(field: FormField) {
    if (errorField === field) {
      setErrorField(null)
      setError(null)
    }
  }

  function sectionClass(field: FormField) {
    return errorField === field
      ? "space-y-4 rounded-md border-2 border-destructive p-4"
      : "space-y-4 border-t pt-6 first:border-t-0 first:pt-0"
  }

  function toggleActivityType(value: string) {
    setActivityTypes((current) =>
      current.includes(value)
        ? current.filter((type) => type !== value)
        : [...current, value],
    )
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError(null)
    setErrorField(null)

    if (!name.trim()) {
      setError("وارد کردن نام الزامی است.")
      setErrorField("name")
      return
    }

    if (!nationalId.trim()) {
      setError("وارد کردن شناسه ملی الزامی است.")
      setErrorField("nationalId")
      return
    }

    if (
      email.trim() &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
    ) {
      setError("ایمیل معتبر نیست.")
      setErrorField("email")
      return
    }

    if (isAdmin) {
      if (!loginPhone.trim()) {
        setError("وارد کردن موبایل ورود الزامی است.")
        setErrorField("loginPhone")
        return
      }

      if (!/^09\d{9}$/.test(toEnglishDigits(loginPhone.trim()))) {
        setError("موبایل ورود باید ۱۱ رقم و با ۰۹ شروع شود.")
        setErrorField("loginPhone")
        return
      }

      if (!isEdit && !loginEmail.trim()) {
        setError("وارد کردن ایمیل ورود الزامی است.")
        setErrorField("loginEmail")
        return
      }

      if (
        loginEmail.trim() &&
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(loginEmail.trim())
      ) {
        setError("ایمیل ورود معتبر نیست.")
        setErrorField("loginEmail")
        return
      }
    }

    if (isRegister) {
      if (
        loginEmail.trim() &&
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(loginEmail.trim())
      ) {
        setError("ایمیل معتبر نیست.")
        setErrorField("loginEmail")
        return
      }
    }

    if (offerings.length === 0) {
      setOfferingError("لطفاً حداقل یک برند و دسته‌بندی اضافه کنید.")
      setErrorField("offerings")
      return
    }

    setOfferingError(null)

    const locations: {
      kind: "head_office" | "factory"
      address: string
      phone: string
    }[] = []

    if (headOfficeAddress.trim() || headOfficePhone.trim()) {
      locations.push({
        kind: "head_office",
        address: headOfficeAddress,
        phone: headOfficePhone,
      })
    }

    for (const factory of factories) {
      locations.push({
        kind: "factory",
        address: factory.address,
        phone: factory.phone,
      })
    }

    const contacts: {
      role: "ceo" | "board_member" | "sales_manager" | "technical_manager"
      fullName: string
      phone: string
    }[] = []

    if (ceoName.trim() || ceoPhone.trim()) {
      contacts.push({ role: "ceo", fullName: ceoName, phone: ceoPhone })
    }

    for (const member of boardMembers) {
      contacts.push({
        role: "board_member",
        fullName: member.fullName,
        phone: member.phone,
      })
    }

    for (const manager of salesManagers) {
      contacts.push({
        role: "sales_manager",
        fullName: manager.fullName,
        phone: manager.phone,
      })
    }

    for (const manager of technicalManagers) {
      contacts.push({
        role: "technical_manager",
        fullName: manager.fullName,
        phone: manager.phone,
      })
    }

    startTransition(async () => {
      // check every document before the company is saved
      const ready: { title: string; expiry: string; file: File }[] = []
      for (const row of documents) {
        const title = row.title.trim()
        let problem: string | null = null
        if (!title || !row.file) {
          problem = "برای هر مدرک عنوان و فایل را وارد کنید."
        } else if (title.length > 100) {
          problem = "عنوان سند حداکثر ۱۰۰ نویسه است."
        } else if (ready.some((other) => other.title === title)) {
          problem = "عنوان دو مدرک یکسان است."
        } else if (!parseExpiry(row.expiry)) {
          problem = "تاریخ را به شکل ۱۴۰۶/۰۳/۱۵ وارد کنید."
        } else {
          const prepared = await prepareFile(row.file)
          if (prepared.file) {
            ready.push({ title, expiry: row.expiry, file: prepared.file })
          } else {
            problem = prepared.error
          }
        }
        if (problem) {
          setError(problem)
          setErrorField(null)
          return
        }
      }

      const payload = {
        name,
        description,
        email,
        website,
        activityTypes,
        registrationNumber,
        registrationYear,
        nationalId,
        locations,
        contacts,
        offerings,
        login: isAdmin
          ? { phone: loginPhone, email: loginEmail }
          : isRegister
            ? { phone: verifiedPhone ?? "", email: loginEmail }
            : undefined,
      }

      const result = isVendorEdit
        ? await updateMySupplier(payload)
        : isRegister
          ? await registerSupplier(payload)
          : isEdit && supplierId
          ? await updateSupplier(supplierId, payload)
          : await createSupplier(payload)

      if (result?.error) {
        setError(result.error)
        setErrorField(result.field ?? null)
        return
      }

      const newId = result && "supplierId" in result ? result.supplierId : undefined
      if (typeof newId !== "string") {
        return
      }
      const nextPath = isRegister
        ? "/dashboard/my-company#documents"
        : isAdmin
          ? `/dashboard/suppliers/${newId}#documents`
          : "/dashboard"

      const failed: string[] = []
      for (const doc of ready) {
        const problem = await uploadDocument(newId, doc.title, doc.expiry, doc.file, false)
        if (problem) {
          failed.push(doc.title)
        }
      }
      if (failed.length > 0) {
        setSavedPath(nextPath)
        setError(`شرکت ثبت شد، ولی این مدارک ارسال نشدند: ${failed.join("، ")}`)
        setErrorField(null)
        return
      }
      router.push(nextPath)
    })
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          {isVendorEdit
            ? "ویرایش اطلاعات شرکت"
            : isRegister
            ? "ثبت‌نام تأمین‌کننده"
            : isEdit
              ? "ویرایش تأمین‌کننده"
              : "تأمین‌کننده جدید"}
        </CardTitle>
      </CardHeader>
      <CardContent>
        {isVendorEdit && (
          <p className="mb-6 rounded-md border bg-muted/40 p-3 text-sm text-muted-foreground">
            نام، شناسه ملی، شماره و سال ثبت و نوع فعالیت بعد از ثبت قفل است؛ فقط خانه‌های خالی را می‌توانید پر کنید.
            توضیحات، ایمیل و وب‌سایت همیشه قابل ویرایش‌اند و شرکت شما را از فهرست خارج نمی‌کنند.
            تغییر آدرس‌ها، افراد، برندها و دسته‌بندی‌ها شرکت را دوباره برای بررسی به ادمین می‌فرستد و تا زمان تأیید برای بازدیدکنندگان نمایش داده نمی‌شود.
          </p>
        )}

        <form onSubmit={handleSubmit} noValidate className="space-y-6">
          {(error || offeringError) && (
            <div className="fixed top-4 left-1/2 z-50 w-[min(36rem,calc(100vw-2rem))] -translate-x-1/2">
              <FormError
                id="form-error"
                message={error ?? offeringError}
                onClose={() => {
                  setError(null)
                  setOfferingError(null)
                  setErrorField(null)
                }}
              />
            </div>
          )}

          <div className="space-y-6">
            <section className="space-y-4 border-t pt-6 first:border-t-0 first:pt-0">
              <h3 className="font-heading text-base font-bold">اطلاعات پایه</h3>

              <div className="space-y-2">
                <Label htmlFor="name">نام</Label>
                <Input
                  id="name"
                  disabled={isVendorEdit}
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value)
                    clearErrorField("name")
                  }}
                  className={fieldClass("name")}
                  aria-invalid={errorField === "name" ? true : undefined}
                />
              </div>

              <div className="space-y-2">
                <Label>حیطه فعالیت</Label>
                <div className="flex items-center gap-4">
                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      value="production"
                      checked={activityTypes.includes("production")}
                      disabled={lockActivity}
                      onChange={() => toggleActivityType("production")}
                    />
                    تولید
                  </label>
                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      value="supply"
                      checked={activityTypes.includes("supply")}
                      disabled={lockActivity}
                      onChange={() => toggleActivityType("supply")}
                    />
                    تأمین
                  </label>
                </div>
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
                  <Label htmlFor="email">ایمیل</Label>
                  <Input
                    id="email"
                    type="email"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value)
                      clearErrorField("email")
                    }}
                    className={fieldClass("email")}
                    aria-invalid={errorField === "email" ? true : undefined}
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
              </div>
            </section>

            <section className="space-y-4 border-t pt-6 first:border-t-0 first:pt-0">
              <h3 className="font-heading text-base font-bold">اطلاعات ثبتی</h3>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="registrationNumber">شماره ثبت</Label>
                  <Input
                    id="registrationNumber"
                    disabled={lock(initialValues?.registrationNumber)}
                    value={registrationNumber}
                    onChange={(e) => setRegistrationNumber(e.target.value)}
                    dir="ltr"
                    inputMode="numeric"
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="registrationYear">سال ثبت (شمسی)</Label>
                  <Input
                    id="registrationYear"
                    disabled={lock(initialValues?.registrationYear)}
                    value={registrationYear}
                    onChange={(e) => {
                      setRegistrationYear(e.target.value)
                      clearErrorField("registrationYear")
                    }}
                    dir="ltr"
                    inputMode="numeric"
                    placeholder="مثلاً ۱۳۹۰"
                    className={fieldClass("registrationYear")}
                    aria-invalid={
                      errorField === "registrationYear" ? true : undefined
                    }
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="nationalId">شناسه ملی (الزامی)</Label>
                  <Input
                    id="nationalId"
                    disabled={isVendorEdit}
                    value={nationalId}
                    onChange={(e) => {
                      setNationalId(e.target.value)
                      clearErrorField("nationalId")
                    }}
                    dir="ltr"
                    inputMode="numeric"
                    className={fieldClass("nationalId")}
                    aria-invalid={errorField === "nationalId" ? true : undefined}
                  />
                </div>
              </div>
            </section>

            <section
              id="offerings-section"
              className={sectionClass("offerings")}
            >
              <h3 className="font-heading text-base font-bold">دسته‌بندی و برند</h3>

              <OfferingPicker
                brands={brands}
                categories={categories}
                offerings={offerings}
                onChange={(value) => {
                  setOfferings(value)
                  setOfferingError(null)
                  clearErrorField("offerings")
                }}
              />
            </section>

            <section
              id="locations-section"
              className={sectionClass("locations")}
            >
              <h3 className="font-heading text-base font-bold">ارتباط</h3>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="headOfficeAddress">آدرس دفتر مرکزی</Label>
                  <Input
                    id="headOfficeAddress"
                    value={headOfficeAddress}
                    onChange={(e) => setHeadOfficeAddress(e.target.value)}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="headOfficePhone">تلفن دفتر مرکزی</Label>
                  <Input
                    id="headOfficePhone"
                    value={headOfficePhone}
                    onChange={(e) => setHeadOfficePhone(e.target.value)}
                    dir="ltr"
                    inputMode="tel"
                  />
                </div>
              </div>

              <FactoryListField rows={factories} onChange={setFactories} />
            </section>

            <section id="people-section" className={sectionClass("contacts")}>
              <h3 className="font-heading text-base font-bold">افراد</h3>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="ceoName">مدیرعامل</Label>
                  <Input
                    id="ceoName"
                    value={ceoName}
                    onChange={(e) => setCeoName(e.target.value)}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="ceoPhone">تلفن مدیرعامل</Label>
                  <Input
                    id="ceoPhone"
                    value={ceoPhone}
                    onChange={(e) => setCeoPhone(e.target.value)}
                    dir="ltr"
                    inputMode="tel"
                  />
                </div>
              </div>

              <PersonListField
                label="اعضای هیئت‌مدیره"
                addLabel="افزودن عضو هیئت‌مدیره"
                idPrefix="board"
                rows={boardMembers}
                onChange={setBoardMembers}
              />

              <PersonListField
                label="مدیران فروش"
                addLabel="افزودن مدیر فروش"
                idPrefix="sales"
                rows={salesManagers}
                onChange={setSalesManagers}
              />

              <PersonListField
                label="مدیران فنی"
                addLabel="افزودن مدیر فنی"
                idPrefix="technical"
                rows={technicalManagers}
                onChange={setTechnicalManagers}
              />
            </section>

            {canAttach && <PendingDocuments rows={documents} onChange={setDocuments} />}

            {isRegister && (
              <section className="space-y-4 border-t pt-6 first:border-t-0 first:pt-0">
                <h3 className="font-heading text-base font-bold">اطلاعات ورود</h3>

                <p className="text-sm text-muted-foreground">
                  با همین موبایل و کد پیامک‌شده وارد می‌شوید. ایمیل برای
                  ارتباط‌های بعدی لازم است.
                </p>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="verifiedPhone">موبایل ورود</Label>
                    <Input
                      id="verifiedPhone"
                      value={verifiedPhone ?? ""}
                      readOnly
                      disabled
                      dir="ltr"
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="loginEmail">ایمیل (اختیاری)</Label>
                    <Input
                      id="loginEmail"
                      type="email"
                      value={loginEmail}
                      onChange={(e) => {
                        setLoginEmail(e.target.value)
                        clearErrorField("loginEmail")
                      }}
                      dir="ltr"
                      className={fieldClass("loginEmail")}
                      aria-invalid={
                        errorField === "loginEmail" ? true : undefined
                      }
                    />
                  </div>
                </div>
              </section>
            )}

            {isAdmin && (
              <section className="space-y-4 border-t pt-6 first:border-t-0 first:pt-0">
                <h3 className="font-heading text-base font-bold">اطلاعات ورود</h3>

                <p className="text-sm text-muted-foreground">
                  فقط ادمین این بخش را می‌بیند. تأمین‌کننده بعداً با این موبایل و
                  ایمیل وارد سیستم می‌شود.
                </p>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="loginPhone">موبایل ورود (الزامی)</Label>
                    <Input
                      id="loginPhone"
                      value={loginPhone}
                      onChange={(e) => {
                        setLoginPhone(e.target.value)
                        clearErrorField("loginPhone")
                      }}
                      dir="ltr"
                      inputMode="tel"
                      className={fieldClass("loginPhone")}
                      aria-invalid={
                        errorField === "loginPhone" ? true : undefined
                      }
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="loginEmail">ایمیل ورود {isEdit ? "(اختیاری)" : "(الزامی)"}</Label>
                    <Input
                      id="loginEmail"
                      type="email"
                      value={loginEmail}
                      onChange={(e) => {
                        setLoginEmail(e.target.value)
                        clearErrorField("loginEmail")
                      }}
                      dir="ltr"
                      className={fieldClass("loginEmail")}
                      aria-invalid={
                        errorField === "loginEmail" ? true : undefined
                      }
                    />
                  </div>
                </div>
              </section>
            )}
          </div>

          {savedPath && (
            <a href={savedPath} className="block underline">
              رفتن به صفحه‌ی شرکت و ارسال دوباره‌ی مدارک
            </a>
          )}

          <button
            type="submit"
            disabled={isPending || savedPath !== null}
            className={buttonVariants()}
          >
            {isVendorEdit
              ? isPending
                ? "در حال ثبت…"
                : "ثبت تغییرات و ارسال برای بررسی"
              : isRegister
              ? isPending
                ? "در حال ثبت…"
                : "ثبت‌نام و ارسال برای بررسی"
              : isEdit
              ? isPending
                ? "در حال ذخیره…"
                : "ذخیره تغییرات"
              : isPending
                ? "در حال ایجاد…"
                : "ایجاد تأمین‌کننده"}
          </button>
        </form>
      </CardContent>
    </Card>
  )
}
