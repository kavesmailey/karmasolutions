"use server"

import { revalidatePath } from "next/cache"
import { createClient } from "@/lib/supabase/server"
import { toEnglishDigits } from "@/lib/digits"
import { jalaliToIso } from "@/lib/jalali"

export type DocumentResult = { error: string | null }

const BUCKET = "supplier-documents"

// Accepts "1406/03/15" (Persian digits too). Empty means no expiry.
function parseExpiry(value: string): { iso: string | null } | null {
  const text = toEnglishDigits(value.trim())
  if (!text) {
    return { iso: null }
  }
  const match = /^(1[34]\d{2})\/(\d{1,2})\/(\d{1,2})$/.exec(text)
  if (!match) {
    return null
  }
  const iso = jalaliToIso(Number(match[1]), Number(match[2]), Number(match[3]))
  return iso ? { iso } : null
}

function refresh(supplierId: string) {
  revalidatePath(`/dashboard/suppliers/${supplierId}`, "layout")
  revalidatePath("/dashboard/my-company")
}

// The file is already in storage; this records it. RLS decides who may.
export async function registerDocument(
  supplierId: string,
  title: string,
  expiry: string,
  filePath: string,
): Promise<DocumentResult> {
  const docType = title.trim()
  if (!docType || docType.length > 100) {
    return { error: "عنوان سند را (حداکثر ۱۰۰ نویسه) وارد کنید." }
  }

  const parsed = parseExpiry(expiry)
  if (!parsed) {
    return { error: "تاریخ را به شکل ۱۴۰۶/۰۳/۱۵ وارد کنید." }
  }

  const supabase = await createClient()
  const { error } = await supabase.from("supplier_documents").insert({
    supplier_id: supplierId,
    doc_type: docType,
    expires_on: parsed.iso,
    file_path: filePath,
  })

  if (error) {
    console.error(error)
    return {
      error:
        error.code === "23505"
          ? "سندی با همین عنوان ثبت شده است. اول آن را حذف کنید."
          : "ثبت مدرک انجام نشد.",
    }
  }

  refresh(supplierId)
  return { error: null }
}

export async function reviewDocument(
  supplierId: string,
  documentId: string,
  status: "approved" | "rejected",
): Promise<DocumentResult> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from("supplier_documents")
    .update({ status })
    .eq("id", documentId)
    .select("id")

  // RLS blocks silently: no error, zero rows
  if (error || !data?.length) {
    return { error: "ثبت نتیجه‌ی بررسی انجام نشد." }
  }

  refresh(supplierId)
  return { error: null }
}

export async function deleteDocument(
  supplierId: string,
  documentId: string,
): Promise<DocumentResult> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from("supplier_documents")
    .delete()
    .eq("id", documentId)
    .select("file_path")

  if (error || !data?.length) {
    return { error: "حذف مدرک انجام نشد." }
  }

  const { error: fileError } = await supabase.storage
    .from(BUCKET)
    .remove([data[0].file_path])
  if (fileError) {
    console.error(fileError)
  }

  refresh(supplierId)
  return { error: null }
}
