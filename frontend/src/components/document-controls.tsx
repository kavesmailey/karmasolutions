"use client"

import { useRef, useState, useTransition } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { prepareFile, uploadDocument } from "@/lib/upload-document"
import {
  deleteDocument,
  reviewDocument,
} from "@/app/dashboard/suppliers/document-actions"

export function AddDocumentForm({ supplierId }: { supplierId: string }) {
  const [title, setTitle] = useState("")
  const [expiry, setExpiry] = useState("")
  const [file, setFile] = useState<File | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()
  const fileInput = useRef<HTMLInputElement>(null)

  async function upload(chosen: File): Promise<string | null> {
    const prepared = await prepareFile(chosen)
    if (!prepared.file) {
      return prepared.error
    }
    return uploadDocument(supplierId, title, expiry, prepared.file)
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
      {error && <p className="text-sm text-destructive">{error}</p>}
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
      {error && <span className="text-sm text-destructive">{error}</span>}
    </>
  )
}
