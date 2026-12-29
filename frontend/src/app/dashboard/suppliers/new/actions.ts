"use server"

import { redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import {
  mapRpcError,
  prepareSupplierInput,
  resolveOfferingRows,
  type SupplierFormField,
  type SupplierInput,
} from "@/lib/supplier-save"

export type { SupplierFormField } from "@/lib/supplier-save"

export type CreateSupplierInput = SupplierInput

export type CreateSupplierResult = {
  error: string | null
  field?: SupplierFormField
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

  const isAdmin = roleRow.role === "admin"

  const prepared = prepareSupplierInput(input, isAdmin)
  if (!prepared.ok) {
    return { error: prepared.error, field: prepared.field }
  }

  const offerings = await resolveOfferingRows(supabase, input.offerings)
  if (!offerings.ok) {
    return { error: offerings.error, field: offerings.field }
  }

  const { data: supplierId, error: rpcError } = await supabase.rpc("create_supplier_with_details", {
    p_supplier: prepared.data.supplier,
    p_locations: prepared.data.locations,
    p_contacts: prepared.data.contacts,
    p_offerings: offerings.rows,
    p_login: prepared.data.login,
  })

  if (rpcError) {
    return mapRpcError(rpcError)
  }

  // only admin can add documents: take them straight there
  redirect(isAdmin ? `/dashboard/suppliers/${supplierId}#documents` : "/dashboard")
}

