import { createClient } from "@/lib/supabase/server"
import { formatJalali } from "@/lib/jalali"
import {
  AddDocumentForm,
  DocumentButtons,
} from "@/components/document-controls"

const STATUS = {
  pending: { label: "در انتظار بررسی", className: "bg-warning-soft text-foreground" },
  approved: { label: "تأیید شده", className: "bg-success-soft text-foreground" },
  rejected: { label: "رد شده", className: "bg-destructive-soft text-foreground" },
} as const

// today in Tehran as "YYYY-MM-DD"
function todayIso(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tehran" }).format(new Date())
}

export async function SupplierDocuments({
  supplierId,
  role,
}: {
  supplierId: string
  role: "admin" | "editor" | "vendor"
}) {
  const supabase = await createClient()
  const { data: documents, error } = await supabase
    .from("supplier_documents")
    .select("id, doc_type, expires_on, status, file_path")
    .eq("supplier_id", supplierId)
    .order("created_at")

  if (error) {
    throw new Error(error.message)
  }

  // private files: links that work for 10 minutes
  const links = new Map<string, string>()
  if (documents.length > 0) {
    const { data: signed } = await supabase.storage
      .from("supplier-documents")
      .createSignedUrls(
        documents.map((doc) => doc.file_path),
        600,
      )
    for (const item of signed ?? []) {
      if (item.path && item.signedUrl) {
        links.set(item.path, item.signedUrl)
      }
    }
  }

  const today = todayIso()
  const isReviewer = role === "admin" || role === "editor"

  return (
    <div className="space-y-3 text-sm">
      {documents.length === 0 ? (
        <p className="text-muted-foreground">مدرکی ثبت نشده است.</p>
      ) : (
        <ul className="space-y-2">
          {documents.map((doc) => {
            const status = STATUS[doc.status as keyof typeof STATUS]
            const link = links.get(doc.file_path)
            return (
              <li key={doc.id} className="flex flex-wrap items-center gap-2">
                <span className="font-medium">{doc.doc_type}</span>
                <span className={`rounded-md px-2 py-0.5 ${status.className}`}>
                  {status.label}
                </span>
                <span className="text-muted-foreground">
                  {doc.expires_on ? `انقضا: ${formatJalali(doc.expires_on)}` : "بدون انقضا"}
                </span>
                {doc.expires_on && doc.expires_on < today && (
                  <span className="rounded-md bg-destructive-soft px-2 py-0.5 text-foreground">منقضی شده</span>
                )}
                {link && (
                  <a href={link} target="_blank" rel="noreferrer" className="underline">
                    مشاهده‌ی فایل
                  </a>
                )}
                <DocumentButtons
                  supplierId={supplierId}
                  documentId={doc.id}
                  canApprove={isReviewer && doc.status !== "approved"}
                  canReject={isReviewer && doc.status !== "rejected"}
                  canDelete={role === "admin" || (role === "vendor" && doc.status !== "approved")}
                />
              </li>
            )
          })}
        </ul>
      )}
      {role !== "editor" && <AddDocumentForm supplierId={supplierId} />}
    </div>
  )
}
