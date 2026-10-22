import type { SupabaseClient } from "@supabase/supabase-js"
import { normalizeBrandName } from "@/lib/brand-names"
import { toEnglishDigits } from "@/lib/digits"
import type { Offering } from "@/components/offering-picker"

export type SupplierFormField =
  | "name"
  | "registrationYear"
  | "nationalId"
  | "contacts"
  | "locations"
  | "loginPhone"
  | "loginEmail"

export type SupplierInput = {
  name: string
  description: string
  email: string
  website: string
  activityTypes: string[]
  registrationNumber: string
  registrationYear: string
  nationalId: string
  locations: { kind: "head_office" | "factory"; address: string; phone: string }[]
  contacts: { role: "ceo" | "board_member" | "sales_manager" | "technical_manager"; fullName: string; phone: string }[]
  offerings: Offering[]
  login?: { phone: string; email: string }
}

export type SaveError = { error: string; field?: SupplierFormField }

export type PreparedSupplier = {
  supplier: {
    name: string
    description: string
    email: string
    website: string
    activity_types: string[]
    registration_number: string
    registration_year: string
    national_id: string
  }
  locations: { kind: "head_office" | "factory"; address: string; phone: string }[]
  contacts: {
    role: "ceo" | "board_member" | "sales_manager" | "technical_manager"
    full_name: string
    phone: string
  }[]
  login: { phone: string; email: string } | null
}

export function prepareSupplierInput(
  input: SupplierInput,
  isAdmin: boolean,
): ({ ok: true; data: PreparedSupplier }) | ({ ok: false } & SaveError) {
  let login: { phone: string; email: string } | null = null

  const name = input.name.trim()
  if (!name) {
    return { ok: false, error: "وارد کردن نام الزامی است.", field: "name" }
  }

  const description = input.description.trim()
  const email = input.email.trim()
  const website = input.website.trim()
  const registrationNumber = toEnglishDigits(input.registrationNumber.trim())
  const registrationYear = toEnglishDigits(input.registrationYear.trim())
  const nationalId = toEnglishDigits(input.nationalId.trim())

  const activityTypes = Array.from(
    new Set(
      input.activityTypes.filter(
        (type) => type === "production" || type === "supply",
      ),
    ),
  )

  const locations = input.locations
    .map((location) => ({
      kind: location.kind,
      address: location.address.trim(),
      phone: toEnglishDigits(location.phone.trim()),
    }))
    .filter((location) => location.address || location.phone)

  const contacts: {
    role: "ceo" | "board_member" | "sales_manager" | "technical_manager"
    full_name: string
    phone: string
  }[] = []

  for (const contact of input.contacts) {
    const fullName = contact.fullName.trim()
    const phone = toEnglishDigits(contact.phone.trim())

    if (!fullName && !phone) {
      continue
    }

    if (!fullName) {
      return { ok: false, error: "نام فرد الزامی است.", field: "contacts" }
    }

    contacts.push({ role: contact.role, full_name: fullName, phone })
  }

  if (registrationYear) {
    const year = Number(registrationYear)
    if (
      !Number.isInteger(year) ||
      !/^\d+$/.test(registrationYear) ||
      year < 1300 ||
      year > 1500
    ) {
      return {
        ok: false,
        error: "سال ثبت باید عددی بین ۱۳۰۰ و ۱۵۰۰ باشد.",
        field: "registrationYear",
      }
    }
  }

  if (!nationalId) {
    return {
      ok: false,
      error: "وارد کردن شناسه ملی الزامی است.",
      field: "nationalId",
    }
  }

  if (nationalId && !/^\d{11}$/.test(nationalId)) {
    return {
      ok: false,
      error: "شناسه ملی باید ۱۱ رقم باشد.",
      field: "nationalId",
    }
  }

  if (locations.filter((location) => location.kind === "head_office").length > 1) {
    return {
      ok: false,
      error: "فقط یک دفتر مرکزی می‌توان ثبت کرد.",
      field: "locations",
    }
  }

  if (contacts.filter((contact) => contact.role === "ceo").length > 1) {
    return {
      ok: false,
      error: "فقط یک مدیرعامل می‌توان ثبت کرد.",
      field: "contacts",
    }
  }

  if (isAdmin) {
    const loginPhone = toEnglishDigits((input.login?.phone ?? "").trim())
    const loginEmail = (input.login?.email ?? "").trim()

    if (!loginPhone) {
      return {
        ok: false,
        error: "وارد کردن موبایل ورود الزامی است.",
        field: "loginPhone",
      }
    }

    if (!/^09\d{9}$/.test(loginPhone)) {
      return {
        ok: false,
        error: "موبایل ورود باید ۱۱ رقم و با ۰۹ شروع شود.",
        field: "loginPhone",
      }
    }

    if (!loginEmail) {
      return {
        ok: false,
        error: "وارد کردن ایمیل ورود الزامی است.",
        field: "loginEmail",
      }
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(loginEmail)) {
      return { ok: false, error: "ایمیل ورود معتبر نیست.", field: "loginEmail" }
    }

    login = { phone: loginPhone, email: loginEmail }
  }

  return {
    ok: true,
    data: {
      supplier: {
        name,
        description,
        email,
        website,
        activity_types: activityTypes,
        registration_number: registrationNumber,
        registration_year: registrationYear,
        national_id: nationalId,
      },
      locations,
      contacts,
      login,
    },
  }
}

export async function resolveOfferingRows(
  supabase: SupabaseClient,
  offerings: Offering[],
): Promise<
  | { ok: true; rows: { brand_id: string; category_id: string }[] }
  | ({ ok: false } & SaveError)
> {
  const offeringRows: {
    brand_id: string
    category_id: string
  }[] = []

  for (const offering of offerings) {
    let brandId: string

    if (offering.brand.kind === "existing") {
      brandId = offering.brand.id
    } else {
      const nameFa = normalizeBrandName(offering.brand.name_fa)
      const nameEn = normalizeBrandName(offering.brand.name_en)

      const lookup = await findBrandId(supabase, nameFa, nameEn)
      if (lookup.error) {
        console.error(lookup.error)
        return { ok: false, error: "ثبت تأمین‌کننده ناموفق بود." }
      }

      if (lookup.id) {
        brandId = lookup.id
      } else {
        const { data: createdBrand, error: brandError } = await supabase
          .from("brands")
          .insert({
            name_fa: nameFa || null,
            name_en: nameEn || null,
          })
          .select("id")
          .single()

        if (brandError) {
          if (brandError.code === "23505") {
            const retry = await findBrandId(supabase, nameFa, nameEn)
            if (retry.error) {
              console.error(retry.error)
              return { ok: false, error: "ثبت تأمین‌کننده ناموفق بود." }
            }

            if (retry.id) {
              brandId = retry.id
            } else {
              console.error(brandError)
              return { ok: false, error: "ثبت تأمین‌کننده ناموفق بود." }
            }
          } else {
            console.error(brandError)
            return { ok: false, error: "ثبت تأمین‌کننده ناموفق بود." }
          }
        } else {
          brandId = createdBrand.id
        }
      }
    }

    offeringRows.push({
      brand_id: brandId,
      category_id: offering.category_id,
    })
  }

  return { ok: true, rows: offeringRows }
}

type BrandLookupResult =
  | { id: string; error: null }
  | { id: null; error: unknown }

async function findBrandId(
  supabase: SupabaseClient,
  nameFa: string,
  nameEn: string,
): Promise<BrandLookupResult> {
  if (nameFa) {
    const { data, error } = await supabase
      .from("brands")
      .select("id")
      .eq("name_fa", nameFa)
      .limit(1)

    if (error) {
      return { id: null, error }
    }

    if (data && data.length > 0) {
      return { id: data[0].id, error: null }
    }
  }

  if (nameEn) {
    const { data, error } = await supabase
      .from("brands")
      .select("id")
      .ilike("name_en", escapeLike(nameEn))
      .limit(1)

    if (error) {
      return { id: null, error }
    }

    if (data && data.length > 0) {
      return { id: data[0].id, error: null }
    }
  }

  return { id: null, error: null }
}

export function mapRpcError(error: {
  code?: string
  message?: string
}): SaveError {
  const message = error.message ?? ""

  if (message.includes("suppliers_national_id_key")) {
    return {
      error: "این شناسه ملی قبلاً ثبت شده است.",
      field: "nationalId",
    }
  }
  if (message.includes("supplier_contacts_one_ceo")) {
    return { error: "فقط یک مدیرعامل می‌توان ثبت کرد.", field: "contacts" }
  }
  if (message.includes("supplier_locations_one_head_office")) {
    return { error: "فقط یک دفتر مرکزی می‌توان ثبت کرد.", field: "locations" }
  }
  if (message.includes("suppliers_national_id_format")) {
    return { error: "شناسه ملی باید ۱۱ رقم باشد.", field: "nationalId" }
  }
  if (message.includes("suppliers_registration_year_check")) {
    return {
      error: "سال ثبت باید عددی بین ۱۳۰۰ و ۱۵۰۰ باشد.",
      field: "registrationYear",
    }
  }
  if (error.code === "42501") {
    return { error: "شما اجازه ایجاد تأمین‌کننده را ندارید." }
  }
  if (error.code === "23502" && message.includes("national_id")) {
    return { error: "وارد کردن شناسه ملی الزامی است.", field: "nationalId" }
  }
  if (message.includes("supplier_logins_phone_key")) {
    return {
      error: "این موبایل قبلاً برای تأمین‌کننده دیگری ثبت شده است.",
      field: "loginPhone",
    }
  }
  if (message.includes("supplier_logins_email_key")) {
    return {
      error: "این ایمیل قبلاً برای تأمین‌کننده دیگری ثبت شده است.",
      field: "loginEmail",
    }
  }
  if (message.includes("supplier_logins_phone_format")) {
    return {
      error: "موبایل ورود باید ۱۱ رقم و با ۰۹ شروع شود.",
      field: "loginPhone",
    }
  }
  if (message.includes("supplier_logins_email_format")) {
    return { error: "ایمیل ورود معتبر نیست.", field: "loginEmail" }
  }

  console.error(error)
  return { error: "ثبت تأمین‌کننده ناموفق بود." }
}

function escapeLike(value: string): string {
  return value.replace(/[%_]/g, (char) => `\\${char}`)
}
