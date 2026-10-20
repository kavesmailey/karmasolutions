"use server"

import { redirect } from "next/navigation"
import type { SupabaseClient } from "@supabase/supabase-js"
import { createClient } from "@/lib/supabase/server"
import { normalizeBrandName } from "@/lib/brand-names"
import { toEnglishDigits } from "@/lib/digits"
import type { Offering } from "@/components/offering-picker"

export type CreateSupplierInput = {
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
}

export type CreateSupplierResult = {
  error: string | null
}

export async function createSupplier(
  input: CreateSupplierInput,
): Promise<CreateSupplierResult> {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect("/login")
  }

  const { data: roleRow } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", user.id)
    .maybeSingle()

  if (!roleRow || (roleRow.role !== "admin" && roleRow.role !== "editor")) {
    return { error: "شما اجازه ایجاد تأمین‌کننده را ندارید." }
  }

  const name = input.name.trim()
  if (!name) {
    return { error: "وارد کردن نام الزامی است." }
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
      return { error: "نام فرد الزامی است." }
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
      return { error: "سال ثبت باید عددی بین ۱۳۰۰ و ۱۵۰۰ باشد." }
    }
  }

  if (nationalId && !/^\d{11}$/.test(nationalId)) {
    return { error: "شناسه ملی باید ۱۱ رقم باشد." }
  }

  if (locations.filter((location) => location.kind === "head_office").length > 1) {
    return { error: "فقط یک دفتر مرکزی می‌توان ثبت کرد." }
  }

  if (contacts.filter((contact) => contact.role === "ceo").length > 1) {
    return { error: "فقط یک مدیرعامل می‌توان ثبت کرد." }
  }

  const offeringRows: {
    brand_id: string
    category_id: string
  }[] = []

  for (const offering of input.offerings) {
    let brandId: string

    if (offering.brand.kind === "existing") {
      brandId = offering.brand.id
    } else {
      const nameFa = normalizeBrandName(offering.brand.name_fa)
      const nameEn = normalizeBrandName(offering.brand.name_en)

      const lookup = await findBrandId(supabase, nameFa, nameEn)
      if (lookup.error) {
        console.error(lookup.error)
        return { error: "ثبت تأمین‌کننده ناموفق بود." }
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
              return { error: "ثبت تأمین‌کننده ناموفق بود." }
            }

            if (retry.id) {
              brandId = retry.id
            } else {
              console.error(brandError)
              return { error: "ثبت تأمین‌کننده ناموفق بود." }
            }
          } else {
            console.error(brandError)
            return { error: "ثبت تأمین‌کننده ناموفق بود." }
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

  const { error: rpcError } = await supabase.rpc("create_supplier_with_details", {
    p_supplier: {
      name,
      description,
      email,
      website,
      activity_types: activityTypes,
      registration_number: registrationNumber,
      registration_year: registrationYear,
      national_id: nationalId,
    },
    p_locations: locations,
    p_contacts: contacts,
    p_offerings: offeringRows,
  })

  if (rpcError) {
    return { error: mapRpcError(rpcError) }
  }

  redirect("/dashboard")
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

function mapRpcError(error: { code?: string; message?: string }): string {
  const message = error.message ?? ""

  if (message.includes("suppliers_national_id_key")) {
    return "این شناسه ملی قبلاً ثبت شده است."
  }
  if (message.includes("supplier_contacts_one_ceo")) {
    return "فقط یک مدیرعامل می‌توان ثبت کرد."
  }
  if (message.includes("supplier_locations_one_head_office")) {
    return "فقط یک دفتر مرکزی می‌توان ثبت کرد."
  }
  if (message.includes("suppliers_national_id_format")) {
    return "شناسه ملی باید ۱۱ رقم باشد."
  }
  if (message.includes("suppliers_registration_year_check")) {
    return "سال ثبت باید عددی بین ۱۳۰۰ و ۱۵۰۰ باشد."
  }
  if (error.code === "42501") {
    return "شما اجازه ایجاد تأمین‌کننده را ندارید."
  }

  console.error(error)
  return "ثبت تأمین‌کننده ناموفق بود."
}

function escapeLike(value: string): string {
  return value.replace(/[%_]/g, (char) => `\\${char}`)
}
