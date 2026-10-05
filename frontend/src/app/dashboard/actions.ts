"use server"

import { revalidatePath } from "next/cache"
import { createClient } from "@/lib/supabase/server"
import { getCurrentUserWithRole } from "@/lib/auth"

export type ActionResult = {
  error: string | null
}

const ADMIN_ONLY_ERROR = "فقط ادمین می‌تواند این کار را انجام دهد."
const UPDATE_FAILED_ERROR = "عملیات انجام نشد."
const UNEXPECTED_ERROR = "خطایی رخ داد."

async function requireAdmin(): Promise<ActionResult | null> {
  const currentUser = await getCurrentUserWithRole()

  if (!currentUser || currentUser.role !== "admin") {
    return { error: ADMIN_ONLY_ERROR }
  }

  return null
}

function revalidateSupplierPaths(supplierId?: string) {
  revalidatePath("/dashboard")
  revalidatePath("/dashboard/suppliers")
  if (supplierId) {
    revalidatePath(`/dashboard/suppliers/${supplierId}`)
  }
}

export async function approveSupplier(
  supplierId: string,
): Promise<ActionResult> {
  const denied = await requireAdmin()
  if (denied) {
    return denied
  }

  const supabase = await createClient()

  const { data, error } = await supabase
    .from("suppliers")
    .update({ status: "published", rejection_reason: null })
    .eq("id", supplierId)
    .select("id")

  if (error) {
    return { error: UNEXPECTED_ERROR }
  }

  if (!data || data.length === 0) {
    return { error: UPDATE_FAILED_ERROR }
  }

  revalidateSupplierPaths(supplierId)
  return { error: null }
}

export async function rejectSupplier(
  supplierId: string,
  reason: string,
): Promise<ActionResult> {
  const denied = await requireAdmin()
  if (denied) {
    return denied
  }

  const trimmedReason = reason.trim()
  if (!trimmedReason) {
    return { error: "نوشتن دلیل رد الزامی است." }
  }

  const supabase = await createClient()

  const { data, error } = await supabase
    .from("suppliers")
    .update({ status: "rejected", rejection_reason: trimmedReason })
    .eq("id", supplierId)
    .select("id")

  if (error) {
    return { error: UNEXPECTED_ERROR }
  }

  if (!data || data.length === 0) {
    return { error: UPDATE_FAILED_ERROR }
  }

  revalidateSupplierPaths(supplierId)
  return { error: null }
}

export async function markNotificationRead(
  notificationId: string,
): Promise<ActionResult> {
  const currentUser = await getCurrentUserWithRole()

  if (!currentUser) {
    return { error: UNEXPECTED_ERROR }
  }

  const supabase = await createClient()

  const { data, error } = await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("id", notificationId)
    .is("read_at", null)
    .select("id")

  if (error) {
    return { error: UNEXPECTED_ERROR }
  }

  if (!data || data.length === 0) {
    return { error: UPDATE_FAILED_ERROR }
  }

  revalidateSupplierPaths()
  return { error: null }
}
