"use server"

import { redirect } from "next/navigation"
import { revalidatePath } from "next/cache"
import { createClient } from "@/lib/supabase/server"
import { getCurrentUserWithRole } from "@/lib/auth"
import {
  mapRpcError,
  prepareSupplierInput,
  resolveOfferingRows,
  type SupplierFormField,
  type SupplierInput,
} from "@/lib/supplier-save"

export type UpdateSupplierResult = {
  error: string | null
  field?: SupplierFormField
}

export async function updateSupplier(
  supplierId: string,
  input: SupplierInput,
): Promise<UpdateSupplierResult> {
  const currentUser = await getCurrentUserWithRole()

  if (!currentUser) {
    redirect("/login")
  }

  if (currentUser.role !== "admin") {
    return { error: "فقط ادمین می‌تواند تأمین‌کننده را ویرایش کند." }
  }

  const prepared = prepareSupplierInput(input, true)
  if (!prepared.ok) {
    return { error: prepared.error, field: prepared.field }
  }

  const supabase = await createClient()

  const offerings = await resolveOfferingRows(supabase, input.offerings)
  if (!offerings.ok) {
    return { error: offerings.error, field: offerings.field }
  }

  const { error: rpcError } = await supabase.rpc("update_supplier_with_details", {
    p_id: supplierId,
    p_supplier: prepared.data.supplier,
    p_locations: prepared.data.locations,
    p_contacts: prepared.data.contacts,
    p_offerings: offerings.rows,
    p_login: prepared.data.login,
  })

  if (rpcError) {
    if (rpcError.code === "42501") {
      return { error: "شما اجازه ویرایش تأمین‌کننده را ندارید." }
    }
    if (rpcError.code === "P0002") {
      return { error: "تأمین‌کننده یافت نشد." }
    }
    return mapRpcError(rpcError)
  }

  revalidatePath("/dashboard")
  revalidatePath("/dashboard/suppliers")
  revalidatePath(`/dashboard/suppliers/${supplierId}`)

  redirect(`/dashboard/suppliers/${supplierId}`)
}
