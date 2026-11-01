export type ChangeLogChanges = {
  fields?: { field: string; before: unknown; after: unknown }[]
  added?: Record<string, Record<string, string>[]>
  removed?: Record<string, Record<string, string>[]>
}

const FIELD_LABELS: Record<string, string> = {
  name: "نام",
  national_id: "شناسه ملی",
  login_phone: "موبایل ورود",
  login_email: "ایمیل ورود",
  description: "توضیحات",
  email: "ایمیل شرکت",
  website: "وب‌سایت",
  registration_number: "شماره ثبت",
  registration_year: "سال ثبت",
  activity_types: "حیطه فعالیت",
}

const ACTIVITY_LABELS: Record<string, string> = {
  production: "تولید",
  supply: "تأمین",
}

const CONTACT_LABELS: Record<string, string> = {
  ceo: "مدیرعامل",
  board_member: "عضو هیئت‌مدیره",
  sales_manager: "مدیر فروش",
  technical_manager: "مدیر فنی",
}

const GROUP_LABELS: Record<string, string> = {
  locations: "آدرس",
  contacts: "فرد",
  offerings: "برند و دسته‌بندی",
}

export const STATUS_LABELS: Record<string, string> = {
  pending_review: "در حال بررسی",
  published: "منتشرشده",
  rejected: "ردشده",
  needs_revision: "نیازمند اصلاح",
  inactive: "غیرفعال",
}

function formatFieldValue(field: string, value: unknown): string {
  if (Array.isArray(value)) {
    return value
      .map((item) =>
        field === "activity_types"
          ? (ACTIVITY_LABELS[String(item)] ?? String(item))
          : String(item),
      )
      .join("، ")
  }
  return value === null || value === undefined ? "" : String(value)
}

function describeItem(group: string, item: Record<string, string>): string {
  if (group === "locations") {
    const kind = item.kind === "head_office" ? "دفتر مرکزی" : "کارخانه"
    return [kind, item.address, item.phone].filter(Boolean).join(" | ")
  }
  if (group === "contacts") {
    const role = CONTACT_LABELS[item.role] ?? item.role
    return [role, item.full_name, item.phone].filter(Boolean).join(" | ")
  }
  const brand =
    item.brand_fa && item.brand_en
      ? `${item.brand_fa} (${item.brand_en})`
      : item.brand_fa || item.brand_en
  return [item.category, brand].filter(Boolean).join(" — ")
}

// One readable line per change of a vendor edit.
export function describeEdit(changes: ChangeLogChanges): string[] {
  const lines: string[] = []
  for (const f of changes.fields ?? []) {
    const label = FIELD_LABELS[f.field] ?? f.field
    const before = formatFieldValue(f.field, f.before)
    const after = formatFieldValue(f.field, f.after)
    lines.push(
      before
        ? `${label}: از «${before}» به «${after}»`
        : `${label} پر شد: «${after}»`,
    )
  }
  for (const [group, items] of Object.entries(changes.added ?? {})) {
    for (const item of items) {
      lines.push(
        `${GROUP_LABELS[group] ?? group} اضافه شد: ${describeItem(group, item)}`,
      )
    }
  }
  for (const [group, items] of Object.entries(changes.removed ?? {})) {
    for (const item of items) {
      lines.push(
        `${GROUP_LABELS[group] ?? group} حذف شد: ${describeItem(group, item)}`,
      )
    }
  }
  return lines
}
