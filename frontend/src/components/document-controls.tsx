"use client"

import { useRef, useState, useTransition } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { createClient } from "@/lib/supabase/client"
import { shrinkImage } from "@/lib/shrink-image"
import {
  deleteDocument,
  registerDocument,
  reviewDocument,
} from "@/app/dashboard/suppliers/document-actions"

const MAX_BYTES = 5 * 1024 * 1024

const EXTENSIONS: Record<string, string> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
}

export function AddDocumentForm({ supplierId }: { supplierId: string }) {
  const [title, setTitle] = useState("")
  const [expiry, setExpiry] = useState("")
  const [file, setFile] = useState<File | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()
  const fileInput = useRef<HTMLInputElement>(null)

  async function upload(chosen: File): Promise<string | null> {
    const small = await shrinkImage(chosen)
    const extension = EXTENSIONS[small.type]
    if (!extension) {
      return "فقط فایل PDF، JPG یا PNG پذیرفته می‌شود."
    }
    if (small.size > MAX_BYTES) {
      return "حجم فایل بیشتر از ۵ مگابایت است."
    }

    const bucket = createClient().storage.from("supplier-documents")
    const path = `${supplierId}/${crypto.randomUUID()}.${extension}`
    const { error: uploadError } = await bucket.upload(path, small, {
      contentType: small.type,
    })
    if (uploadError) {
      console.error(uploadError)
      return "آپلود فایل انجام نشد."
    }

    const result = await registerDocument(supplierId, title, expiry, path)
    if (result.error) {
      await bucket.remove([path])
    }
    return result.error
  }

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    if (!title.trim() || !file) {
      setError("عنوان سند و فایل را وارد کنید.")
      return
    }
    startTransition(async () => {
      const message = await upload(file)
      setError(message)
      if (!message) {
        setTitle("")
        setExpiry("")
        setFile(null)
        if (fileInput.current) {
          fileInput.current.value = ""
        }
      }
    })
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-2 rounded-lg border p-3">
      <Input
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="عنوان سند"
        aria-label="عنوان سند"
      />
      <Input
        value={expiry}
        onChange={(e) => setExpiry(e.target.value)}
        placeholder="تاریخ انقضا: ۱۴۰۶/۰۳/۱۵ (اختیاری)"
        aria-label="تاریخ انقضا"
      />
      <Input
        ref={fileInput}
        type="file"
        accept="application/pdf,image/jpeg,image/png"
        onChange={(e) => setFile(e.target.files?.[0] ?? null)}
        aria-label="فایل سند"
      />
      <p className="text-xs text-muted-foreground">PDF، JPG یا PNG، حداکثر ۵ مگابایت</p>
      <Button type="submit" disabled={isPending}>
        {isPending ? "در حال ارسال…" : "ارسال سند"}
      </Button>
      {error && <p className="text-sm text-red-600">{error}</p>}
    </form>
  )
}

export function DocumentButtons({
  supplierId,
  documentId,
  canApprove,
  canReject,
  canDelete,
}: {
  supplierId: string
  documentId: string
  canApprove: boolean
  canReject: boolean
  canDelete: boolean
}) {
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  function run(action: () => Promise<{ error: string | null }>) {
    startTransition(async () => {
      const result = await action()
      setError(result.error)
    })
  }

  return (
    <>
      {canApprove && (
        <Button
          size="sm"
          disabled={isPending}
          onClick={() => run(() => reviewDocument(supplierId, documentId, "approved"))}
        >
          تأیید
        </Button>
      )}
      {canReject && (
        <Button
          variant="outline"
          size="sm"
          disabled={isPending}
          onClick={() => run(() => reviewDocument(supplierId, documentId, "rejected"))}
        >
          رد
        </Button>
      )}
      {canDelete && (
        <Button
          variant="outline"
          size="sm"
          disabled={isPending}
          onClick={() => run(() => deleteDocument(supplierId, documentId))}
        >
          حذف
        </Button>
      )}
      {error && <span className="text-sm text-red-600">{error}</span>}
    </>
  )
}
