# 0 — Context

**پروژه:** پلتفرم Vendor List مصالح ساختمانی (برای کلاینت Karma Solutions / راه‌کارهای کارما)
**فاز فعلی:** فاز ۱ — ثبت و مدیریت دیتابیس تامین‌کنندگان (بدون کالا، بدون AI matching)
**وضعیت این سند:** توافق‌شده ✅ — برای شروع چت/جلسه‌ی جدید استفاده شود

---

## معرفی پروژه

پلتفرمی برای مصالح ساختمانی که:
- تامین‌کنندگان لیست لوازم/مصالح خود را همراه توضیحات و دیتاشیت ثبت می‌کنند
- خریداران مشخصات فنی مورد نیاز را می‌دهند و پلتفرم با کمک هوش مصنوعی بهترین مصالح را پیدا می‌کند
- متخصصان روی تامین‌کنندگان و مصالح کامنت تخصصی و ریت می‌گذارند

**این پروژه برای کلاینت Karma Solutions (راه‌کارهای کارما) ساخته می‌شود** — یک فعال در زنجیره‌ی تامین ساختمان/سلامت/انرژی که کاوه (Kave) از قبل مدیریت اینستاگرامش را هم بر عهده دارد.

**فاز ۱ (فعلی، محدوده‌ی همین سند):** فقط دیتابیس تامین‌کنندگان — بدون کالا، بدون AI matching، بدون کامنت متخصص. هدف: ساخت زیرساخت درستی که وقتی پلتفرم عمومی شد و بقیه‌ی فازها اضافه شدند، نیازی به بازسازی نباشد.

---

## ساختار دامنه

- `karmasolutions.ir` → وب‌سایت اصلی کلاینت (فعلاً فقط صفحه‌ی «به‌زودی» + لینک شبکه‌ی اجتماعی)
- `app.karmasolutions.ir` → خود پلتفرم (این پروژه)
- DNS دامنه در اختیار کاوه است — می‌تواند مستقیم رکورد A/CNAME اضافه کند

---

## تصمیم‌های قطعی زیرساخت

- ✅ **Hosting:** VPS از **ArvanCloud** — از همین ابتدا (نه بعد از MVP)
  - مشخصات شروع: ۲ هسته CPU، ۲-۴ گیگ RAM، Ubuntu 24.04 — سبک شروع می‌شود، بعداً ارتقا می‌یابد
  - دلیل انتخاب آروان به‌جای سرور خارج از ایران: کاربران این پلتفرم (تامین‌کنندگان و خریداران) همگی داخل ایران هستند؛ برخلاف پروژه‌ی دیگر کاوه (AI CFO) که نیاز به دسترسی مستمر خودِ operator در زمان قطعی داخلی داشت، اینجا در صورت قطعی اینترنت داخلی، کاربران نهایی به‌هرحال دسترسی نداشتند صرف‌نظر از محل سرور — پس این ریسک وزن کمتری دارد و latency داخلی/پرداخت ریالی اولویت می‌گیرد
- ✅ **Database:** Supabase **self-hosted** (نه cloud) روی همان VPS آروان، با Docker
  - سه سرویس یکجا: PostgreSQL، Auth، Storage (Storage در فاز ۱ فعلاً استفاده نمی‌شود)
  - Migration فقط از طریق **Supabase CLI** — هرگز تغییر مستقیم schema از GUI
- ✅ **Frontend:** Next.js (App Router) + TypeScript + Tailwind + shadcn/ui — روی همان VPS، پشت reverse proxy (Traefik یا Nginx) که subdomain ها را مسیریابی می‌کند
- ✅ **AI Provider:** در فاز ۱ اضافه نمی‌شود. وقتی لازم شد، از الگوی abstraction layer استفاده شود (`AIProvider → DeepSeek یا هر مدل دیگر`)، هیچ‌جای کد نام provider خاص نوشته نشود
- ✅ **Source Control:** GitHub — ریپو: `github.com/kavesmailey/karmasolutions`
- ✅ **ابزار توسعه:** Aider CLI، اجرا مستقیم روی MacBook Air M2 کاوه (نه Codespaces، نه Devin — محدودیت توکن/ظرفیت)، backed by **DeepSeek API** (اکانت شارژ شده)
  - Devin و Codespaces به‌دلیل تمام‌شدن سریع توکن/ظرفیت کنار گذاشته شدند

---

## ساختار پوشه‌ی ریپو (پیشنهادی، برای رشد آینده)

```
karmasolutions/
├── docs/
│   ├── 0_CONTEXT.md          ← همین سند
│   ├── 1_PRODUCT.md
│   ├── 2_ROADMAP.md
│   ├── 3_TECH_STACK.md
│   ├── 4_FEATURES.md
│   ├── 5_DECISIONS.md
│   └── 6_DATA_MODEL.md       ← schema، taxonomy، RLS policies
├── frontend/                  ← Next.js app (برای app.karmasolutions.ir)
├── landing/                   ← صفحه‌ی "به‌زودی" (برای karmasolutions.ir)
├── supabase/
│   ├── migrations/
│   └── seed.sql
├── infra/
│   ├── docker-compose.yml
│   └── traefik/ (یا nginx/)
├── .env.example
├── .gitignore
└── README.md
```

---

## Schema فاز ۱ (خلاصه — جزئیات کامل در 6_DATA_MODEL.md)

| جدول | نقش |
|---|---|
| `suppliers` | رکورد تامین‌کننده. `status`: draft/pending_review/published/rejected |
| `categories` | ساختار درختی حوزه‌ی کاری (parent_id) |
| `supplier_categories` | جدول واسط many-to-many |
| `user_roles` | admin / editor / viewer |
| `change_requests` | پیشنهاد ویرایش editor + تایید admin |

**قواعد دسترسی:**
- admin: insert/update/delete مستقیم + تایید change requests
- editor: insert مجاز، update فقط از طریق change_requests (نه مستقیم)
- viewer: فقط مشاهده و جست‌وجو
- قید امنیتی سخت (کی UPDATE/DELETE مستقیم می‌زند) → سطح دیتابیس با RLS
- منطق workflow (تایید، اعلان) → سطح اپلیکیشن

---

## مسیر تاریخی تصمیم‌ها (برای جلوگیری از تکرار بحث)

- ابزارهای رایگان AI coding که امتحان و رد شدند: Devin (توکن کم)، Qwen Code OAuth (تایر رایگان حذف شد آوریل ۲۰۲۶)، Gemini CLI (لاگین individual قطع شد ژوئن ۲۰۲۶)، GapGPT به‌عنوان گزینه بررسی شد ولی نهایتاً DeepSeek مستقیم انتخاب شد
- نتیجه‌ی نهایی: DeepSeek API مستقیم + Aider CLI

---

## سوال‌های باز

- [ ] taxonomy کامل دسته‌بندی مصالح (چیلر، لوله فاضلاب، روشنایی و...)
- [ ] تعداد و نقش دقیق افرادی که در فاز ۱ داده وارد می‌کنند
