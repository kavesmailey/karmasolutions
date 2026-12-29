import { createClient } from "@/lib/supabase/client"
import { shrinkImage } from "@/lib/shrink-image"
import { registerDocument } from "@/app/dashboard/suppliers/document-actions"

const MAX_BYTES = 5 * 1024 * 1024

const EXTENSIONS: Record<string, string> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
}

// Shrinks and checks a chosen file, before anything is saved.
export async function prepareFile(
  chosen: File,
): Promise<{ file: File; error: null } | { file: null; error: string }> {
  const file = await shrinkImage(chosen)
  if (!EXTENSIONS[file.type]) {
    return { file: null, error: "فقط فایل PDF، JPG یا PNG پذیرفته می‌شود." }
  }
  if (file.size > MAX_BYTES) {
    return { file: null, error: "حجم فایل بیشتر از ۵ مگابایت است." }
  }
  return { file, error: null }
}

export async function uploadDocument(
  supplierId: string,
  title: string,
  expiry: string,
  file: File,
  revalidate = true,
): Promise<string | null> {
  const bucket = createClient().storage.from("supplier-documents")
  const path = `${supplierId}/${crypto.randomUUID()}.${EXTENSIONS[file.type]}`
  const { error } = await bucket.upload(path, file, { contentType: file.type })
  if (error) {
    console.error(error)
    return "آپلود فایل انجام نشد."
  }

  const result = await registerDocument(supplierId, title, expiry, path, revalidate)
  if (result.error) {
    await bucket.remove([path])
  }
  return result.error
}
