# ۰۶ — مدل داده (Data Model)

نسخه ۰.۴ — ۱۴۰۵/۰۹/۰۴

این سند از خروجی `pg_dump --schema-only` دیتابیس محلی (۱۴۰۵/۰۸/۱۲) استخراج شده و نشان می‌دهد الان چه داریم. بخش آخر تغییرهای برنامه‌ریزی‌شده را فهرست می‌کند. هر تغییر ساختار فقط با migration جدید انجام می‌شود و این سند همان روز به‌روز می‌شود. دیتابیس سرور باید با همین ساختار برابر باشد (`07_server`).

## جدول‌ها

### `categories` — دسته‌بندی
- ستون‌ها: `id`، `name`، `name_en`، `slug`، `parent_id`، `created_at`.
- `slug` یکتا است. `parent_id` به خود جدول اشاره می‌کند.
- تریگر `categories_enforce_two_levels_trigger`: فقط دو سطح مجاز است. ۴۰ دسته‌ی اصلی و ۳۶۹ زیردسته داریم.
- `name_en` را توسعه‌دهنده پر می‌کند، نه کاربر.

### `brands` — برند
- ستون‌ها: `id`، `name_fa`، `name_en`، `created_at`.
- قید: حداقل یکی از دو نام پر باشد.
- ایندکس‌های یکتا: نام فارسی، `lower(name_en)`، و دو ایندکس روی «کلید نرمال‌شده» (`brand_key`) که ی/ي، ک/ك، فاصله‌ی اضافه، نیم‌فاصله و حروف بزرگ و کوچک را یکی می‌کند. یعنی «سیمان تست» و «سيمان   تست » یک برند هستند.
- توابع کمکی: `normalize_brand_name` و `brand_key` (immutable)، و `resolve_or_create_brand` که برند را پیدا می‌کند یا می‌سازد و فقط از داخل تابع‌های دیگر صدا زده می‌شود (برای API بسته است).
- سقف طول نام: ۱۰۰ کاراکتر؛ سقف ۱۰ برند تازه در هر ثبت.

### `suppliers` — وندور
- ستون‌ها: `id`، `vendor_id`، `name`، `status`، `description`، `email`، `website`، `activity_types`، `registration_number`، `registration_year`، `national_id`، `created_by`، `created_at`، `updated_at`، `rejection_reason`، `status_reason`، `status_changed_at`.
- `vendor_id`: به شکل `VND000001`، با sequence `vendor_id_seq`، یکتا و تغییرناپذیر.
- `national_id`: اجباری، یکتا، ۱۱ رقم.
- `activity_types`: آرایه‌ای از `production` و `supply`.
- `registration_year`: سال شمسی، بین ۱۳۰۰ و ۱۵۰۰.
- `status`: یکی از `draft`، `pending_review`، `published`، `rejected`، `needs_revision`، `inactive`.
- دلیل اجباری: برای `rejected` ستون `rejection_reason` و برای `needs_revision` و `inactive` ستون `status_reason` نباید خالی باشد.
- نشانی و تلفن دیگر در این جدول نیستند؛ در `supplier_locations` هستند.
- تریگرها:
  - `suppliers_set_initial_status` (قبل از ثبت): ثبت توسط admin مستقیم `published` می‌شود و بقیه `pending_review`.
  - `suppliers_set_vendor_id_trigger` و `suppliers_lock_vendor_id_trigger`: ساخت و قفل شناسه.
  - `suppliers_set_status_changed_at_trigger` و `suppliers_set_updated_at_trigger`: زمان‌ها.
  - `suppliers_notify_admins` (بعد از ثبت): اعلان `submitted` به همه‌ی admin‌ها.
  - `suppliers_notify_decision` (بعد از تغییر وضعیت): اعلان به تأمین‌کننده (یا اگر حساب ندارد، به سازنده) و خوانده‌شدن اعلان‌های ثبت و ویرایش.
  - `suppliers_log_created` و `suppliers_log_status`: نوشتن در `supplier_change_log`.

### `supplier_locations` — دفتر و کارخانه
- ستون‌ها: `id`، `supplier_id`، `kind`، `address`، `phone`، `created_at`.
- `kind`: `head_office` یا `factory`. هر شرکت فقط یک دفتر مرکزی دارد؛ کارخانه هر تعداد.
- حداقل یکی از نشانی یا تلفن پر باشد. حذف شرکت، موقعیت‌هایش را حذف می‌کند.

### `supplier_contacts` — افراد
- ستون‌ها: `id`، `supplier_id`، `role`، `full_name`، `phone`، `created_at`.
- `role`: `ceo`، `board_member`، `sales_manager`، `technical_manager`. هر شرکت یک مدیرعامل دارد.
- تلفن افراد برای بیننده پنهان است.

### `supplier_logins` — اطلاعات ورود
- ستون‌ها: `id`، `supplier_id`، `login_phone`، `login_email` (می‌تواند خالی باشد)، `auth_user_id`، `created_at`.
- شماره با قالب `09xxxxxxxxx` و **اجباری** است. ایمیل اختیاری است (از ۱۴۰۵/۰۸/۱۳)؛ اگر داده شود قالبش بررسی می‌شود و یکتا است. فرم admin ایمیل را در ثبت تازه اجباری می‌کند.
- یکتا: شرکت، شماره، ایمیل (بدون حساسیت به حروف) و `auth_user_id`. یعنی هر شرکت یک ورود دارد و هر حساب یک شرکت.
- `auth_user_id` به `auth.users` وصل است (با حذف کاربر خالی می‌شود). ثبت‌نام خود تأمین‌کننده آن را پر می‌کند.
- ردیفی که admin می‌سازد `auth_user_id` ندارد و خودکار وصل می‌شود: تریگر `supplier_logins_link_auth_user` (هنگام ساخت یا تغییر شماره‌ی ورود، اگر حساب `vendor` با آن شماره هست) و `assign_vendor_role_to_phone_signup` (هنگام ثبت‌نام صاحب شماره). فقط نقش `vendor` وصل می‌شود و هر حساب فقط به یک شرکت.
- با تغییر شماره‌ی ورود، اتصال حساب قبلی قطع می‌شود و اگر صاحب شماره‌ی جدید حساب `vendor` آزاد داشته باشد، وصل می‌شود (۱۴۰۵/۱۰/۰۷).
- گیرنده‌ی اعلان تصمیم حساب وصل‌شده است؛ سازنده فقط وقتی جایگزین می‌شود که `vendor` نباشد.
- فقط admin این جدول را می‌بیند. تأمین‌کننده با `get_my_supplier_id()` شرکتش را پیدا می‌کند.

### `supplier_offerings` — جفت برند و دسته‌ی هر وندور
- ستون‌ها: `id`، `supplier_id`، `brand_id`، `category_id`، `created_at`.
- سه‌تایی (`supplier_id`، `brand_id`، `category_id`) یکتا است و دسته فقط زیردسته باشد (تریگر `supplier_offerings_enforce_subcategory_trigger`).
- سقف ۳۰ ردیف برای هر شرکت.

### `notifications` — اعلان‌ها
- ستون‌ها: `id`، `recipient_id`، `supplier_id`، `type`، `actor_email`، `created_at`، `read_at`.
- `type`: `submitted`، `approved`، `rejected`، `updated`، `needs_revision`، `inactive`.
- هر کاربر فقط اعلان‌های خودش را می‌خواند و خوانده‌شده می‌کند.
- هر اعلان `approved`، `rejected`، `needs_revision` و `inactive` یک ردیف در `sms_outbox` می‌سازد (تریگر `notifications_sms_decision`).
- قاعده‌ی عدم تکرار برای admin: تا وقتی اعلان `submitted` یا `updated` یک شرکت خوانده نشده، اعلان تازه برای همان شرکت ساخته نمی‌شود.

### `supplier_change_log` — تاریخچه‌ی هر تأمین‌کننده
- ستون‌ها: `id`، `supplier_id`، `actor_id`، `actor_email`، `event`، `changes` (jsonb)، `created_at`.
- `event`: `created`، `edit` (ویرایش تأمین‌کننده)، `admin_edit`، `status`.
- فقط admin و editor می‌خوانند. نوشتن فقط از تابع‌ها و تریگرهای security definer است.
- توجه: رویدادهای یک تراکنش `created_at` یکسان دارند؛ ترتیب را با آن نخوان.

### `change_requests` — درخواست تغییر
- ستون‌ها: `id`، `supplier_id`، `requested_by`، `proposed_changes` (jsonb)، `status`، `reviewed_by`، `created_at`، `reviewed_at`.
- `status`: `pending`، `approved`، `rejected`.
- ساخته شده ولی در رابط کاربری استفاده نمی‌شود (کم‌اولویت؛ `05_decisions`).

### `user_roles` — نقش کاربر

- ستون‌ها: `user_id`، `role`.
- `role`: `admin`، `editor`، `viewer`، `vendor`.
- نقش `vendor` را تریگر `assign_vendor_role_to_phone_signup` (روی ساخت کاربر در `auth.users`) خودکار می‌دهد، فقط وقتی کاربر موبایل دارد و ایمیل ندارد. ثبت‌نام با ایمیل هیچ نقشی نمی‌گیرد.

### `admin_sms_state` — وضعیت پیامک admin
- یک ردیف (`id = 1`): `last_sent_at` (زمان آخرین پیامک موفق به admin‌ها؛ مقدار اولیه `epoch`).
- RLS روشن و بدون policy؛ فقط مالک دیتابیس (اسکریپت سرور) به آن دسترسی دارد.

### `sms_outbox` — صف پیامک تأمین‌کننده
- ستون‌ها: `id`، `phone` (قالب `09…`)، `kind` (`received`، `approved`، `revision`، `rejected`، `inactive`)، `token` (شناسه‌ی وندور)، `created_at`، `sent_at`، `attempts`، `last_error`.
- ردیف را تریگرها می‌سازند: `suppliers_sms_received` (شرکتی که خود تأمین‌کننده ثبت کرده؛ نه شرکتی که admin وارد می‌کند) و `notifications_sms_decision` (تأیید، رد، نیاز به اصلاح، غیرفعال).
- بدون شماره‌ی موبایل برای کاربر، ردیفی ساخته نمی‌شود.
- RLS روشن و بدون دسترسی برای نقش‌های API.

### نماها
- `supplier_directory`: شناسه، شناسه‌ی وندور و نام شرکت‌های منتشرشده، فقط برای admin، editor و viewer.
- `supplier_directory_offerings`: برند و دسته‌ی شرکت‌های منتشرشده (با نام دسته‌ی والد)، با همان دسترسی.

## توابع
| تابع | کار |
|---|---|
| `get_my_role()` | نقش کاربر فعلی برای RLS |
| `get_my_supplier_id()` | شرکت کاربر فعلی از `supplier_logins` |
| `list_users()` | فهرست کاربران با ایمیل، موبایل (قالب `09…`)، نقش، نام و شناسه‌ی شرکت، فقط admin (خطای 42501 برای بقیه) |
| `set_user_role(user, role)` | تغییر نقش بین admin، editor و viewer توسط admin؛ نقش خود و نقش `vendor` قابل تغییر نیست |
| `admin_sms_due(interval)` و `admin_sms_mark_sent()` | تعیین اینکه پیامک admin لازم است یا نه و ثبت ارسال؛ فقط برای اسکریپت سرور |
| `sms_outbox_next()` و `sms_outbox_done(...)` | فهرست پیام‌های آماده‌ی ارسال (حداکثر ۲۰، کمتر از ۳ تلاش، کمتر از یک روز) و ثبت نتیجه؛ فقط برای اسکریپت سرور |
| `sms_local_phone`، `sms_enqueue_received`، `sms_enqueue_decision` | کمکی و تریگرهای صف پیامک؛ برای API بسته‌اند |
| `create_supplier_with_details(...)` | ثبت اتمی شرکت با موقعیت‌ها، افراد، برندها و ورود (admin و editor) |
| `update_supplier_with_details(...)` | ویرایش اتمی توسط admin؛ در `supplier_change_log` ثبت می‌شود |
| `register_supplier(...)` | ثبت شرکت توسط خود تأمین‌کننده؛ هر کاربر `vendor` فقط یک بار |
| `update_my_supplier(...)` | ویرایش توسط تأمین‌کننده با قاعده‌های `05_decisions`؛ تغییر برند، موقعیت یا افراد شرکت را به `pending_review` برمی‌گرداند، ولی تغییر فقط توضیحات، ایمیل و وب‌سایت شرکت منتشرشده را منتشرشده نگه می‌دارد (و admin اعلان `updated` می‌گیرد)؛ شرکت ردشده یا نیازمند اصلاح با هر تغییری به `pending_review` برمی‌گردد |
| `resolve_or_create_brand(...)` | پیدا یا ساخت برند بدون تکرار؛ برای API بسته است |
| `link_login_to_auth_user()` | تریگر وصل‌کردن ردیف ورود به حساب `vendor` صاحب شماره؛ برای API بسته است |
| `notify_admins_of_change(...)` | اعلان `updated` به admin‌ها با قاعده‌ی عدم تکرار |
| `supplier_state`، `supplier_state_diff`، `supplier_snapshot` | عکس لحظه‌ای از شرکت و محاسبه‌ی تغییرها برای تاریخچه و اعلان |
| `actor_label(...)` | نام نمایشی عامل (ایمیل یا شماره) برای تاریخچه |

خطاهای اختصاصی: `P0003` (قبلاً ثبت شده)، `P0004` (شماره‌ی نامعتبر)، `P0005` (نام برند خالی)، `P0006` (نام خیلی بلند)، `P0007` (بیش از ۳۰ برند و دسته)، `P0008` (بیش از ۱۰ برند تازه)، `P0009` (ثبت‌نام نکرده)، `P0010` (شرکت غیرفعال)، `P0011` (بدون تغییر)، `P0012` (بیش از ۲۰ موقعیت)، `P0013` (بیش از ۵۰ مخاطب)، `P0014` (برند و دسته‌ی لازم)، `P0020` (نقش نامعتبر)، `P0021` (تغییر نقش خود)، `P0022` (کاربر پیدا نشد)، `P0023` (نقش `vendor` قابل تغییر نیست)، `42501` (دسترسی ندارد).

## دسترسی (RLS)
RLS روی همه‌ی جدول‌ها فعال است. اگر RLS یک ویرایش را ببندد، خطا نمی‌دهد و صفر سطر تغییر می‌کند.
- **admin:** همه‌چیز.
- **editor:** خواندن همه‌ی شرکت‌ها و تاریخچه، ثبت شرکت و برند؛ ویرایش نه. آدرس، افراد و برند و دسته را فقط به شرکتی اضافه می‌کند که خودش ثبت کرده و در انتظار بررسی است.
- **viewer:** فقط شرکت‌های منتشرشده از طریق نماها، بدون تلفن افراد و اطلاعات ورود.
- **vendor:** فقط شرکت خودش (شرکت، موقعیت‌ها، افراد، برندها) را می‌خواند. هیچ نوشتن مستقیمی ندارد؛ همه‌ی نوشتن‌ها از `register_supplier` و `update_my_supplier` است.
- دسته‌ها و برندها را هر کاربر واردشده می‌خواند (حریم خصوصی برندها برای تأمین‌کننده‌ها یک بدهی شناخته‌شده است).
- `supplier_logins`: فقط admin. `supplier_change_log`: خواندن admin و editor.

## یادداشت‌ها
- تابع `supplier_categories_enforce_subcategory` باقی‌مانده‌ی طراحی قدیمی است و جدول مربوطش دیگر وجود ندارد؛ در اولین پاک‌سازی حذف شود.
- ایندکس `brands_name_en_lower_key` با `brands_name_en_norm_key` هم‌پوشانی دارد و می‌شود یکی را حذف کرد.

## تغییرهای برنامه‌ریزی‌شده

### فاز ۱
- `supplier_offerings`: ستون نقش شرکت نسبت به برند (تولیدکننده، نماینده، توزیع‌کننده، مجری).
- (ساخته شد) `supplier_documents`: عنوان، تاریخ انقضا، مسیر فایل، وضعیت `pending/approved/rejected`، بررسی‌کننده و زمان. فایل‌ها در bucket خصوصی `supplier-documents` با مسیر `<supplier_id>/<name>`. وندور مدرک تأییدشده را حذف نمی‌کند.
- AuditLog عمومی برای عملیات حساس غیر از تغییرهای شرکت (مثلاً تغییر نقش کاربران).
- تابع نرمال‌سازی متن فارسی برای جست‌وجو.
- شماره‌ی موبایل admin‌ها برای پیامک هشدار (جای ذخیره هنوز تعیین نشده).

### فاز ۲
- سوابق پروژه با سطح محرمانگی.
- جدول محصول: برند، دسته، نام، مشخصات فنی (jsonb)، مسیر دیتاشیت.
- فایل رزومه و دیتاشیت (Storage).

### فاز ۳
- پروفایل حرفه‌ای (خبره) و نقش «حرفه‌ای».
- ارزیابی: هدف (برند یا محصول)، ارزیاب، معیارها و امتیاز، مستند، تاریخ، اظهار تعارض منافع، وضعیت بازبینی.

### فاز ۴
- نیاز پروژه و فهرست کوتاه، با سطح محرمانگی.
- نقش «خریدار».

## اصول مدل
- Vendor ID به معنی تأیید نیست.
- داده‌ی ادعایی از داده‌ی تأییدشده جدا ذخیره می‌شود.
- نبود داده با امتیاز صفر یکی نیست.
- تاریخ‌ها میلادی ذخیره و شمسی نمایش داده می‌شوند.
- تأمین‌کننده هیچ‌وقت مستقیم روی جدول‌ها نمی‌نویسد؛ فقط از تابع‌های security definer.
