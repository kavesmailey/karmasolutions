"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { createClient } from "@/lib/supabase/client"
import { Button, buttonVariants } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"

const RESEND_SECONDS = 60
const CODE_LENGTH = 6

const T = {
  title: "ثبت‌نام / ورود تأمین‌کننده",
  phoneHint: "شماره موبایل خود را وارد کنید. کد تأیید برای شما پیامک می‌شود.",
  codeHint: "کد پیامک‌شده به این شماره را وارد کنید:",
  phoneLabel: "شماره موبایل",
  codeLabel: "کد تأیید",
  sendCode: "ارسال کد",
  sending: "در حال ارسال…",
  verify: "ورود",
  verifying: "در حال بررسی…",
  resendIn: "ارسال دوباره تا",
  seconds: "ثانیه دیگر",
  resend: "ارسال دوباره کد",
  changePhone: "تغییر شماره",
  staffLogin: "ورود مدیران و ویرایشگران",
  invalidPhone: "شماره موبایل معتبر نیست. مثال: 09121234567",
  invalidCode: "کد باید فقط عدد و کامل باشد.",
  rateLimit: "تعداد درخواست‌ها زیاد است. چند دقیقه بعد دوباره تلاش کنید.",
  wrongCode: "کد اشتباه است یا منقضی شده. دوباره تلاش کنید یا کد جدید بگیرید.",
  signupClosed: "ثبت‌نام هنوز فعال نیست.",
  smsFailed: "ارسال پیامک ناموفق بود. کمی بعد دوباره تلاش کنید.",
  generic: "مشکلی پیش آمد. دوباره تلاش کنید.",
}

function toEnglishDigits(value: string): string {
  return value
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
}

// Accepts 09121234567, 9121234567, 989121234567 (also with Persian digits).
function toIranianMobile(raw: string): string | null {
  const digits = toEnglishDigits(raw).replace(/\D/g, "")
  let mobile = digits
  if (/^989\d{9}$/.test(digits)) {
    mobile = `0${digits.slice(2)}`
  } else if (/^9\d{9}$/.test(digits)) {
    mobile = `0${digits}`
  }
  return /^09\d{9}$/.test(mobile) ? mobile : null
}

function mapAuthError(error: { code?: string; status?: number }): string {
  const code = error.code ?? ""
  if (code === "over_sms_send_rate_limit" || code === "over_request_rate_limit" || error.status === 429) {
    return T.rateLimit
  }
  if (code === "otp_expired" || code === "otp_disabled") {
    return T.wrongCode
  }
  if (code === "signup_disabled" || code === "otp_signup_disabled") {
    return T.signupClosed
  }
  if (code === "sms_send_failed") {
    return T.smsFailed
  }
  return T.generic
}

export function VendorLoginForm() {
  const router = useRouter()
  const supabase = createClient()

  const [step, setStep] = useState<"phone" | "code">("phone")
  const [phoneInput, setPhoneInput] = useState("")
  const [mobile, setMobile] = useState<string | null>(null)
  const [code, setCode] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [secondsLeft, setSecondsLeft] = useState(0)

  useEffect(() => {
    if (secondsLeft <= 0) {
      return
    }
    const timer = setTimeout(() => setSecondsLeft((s) => s - 1), 1000)
    return () => clearTimeout(timer)
  }, [secondsLeft])

  async function sendCode(target: string) {
    setError(null)
    setLoading(true)

    const { error } = await supabase.auth.signInWithOtp({
      phone: `+98${target.slice(1)}`,
      options: { shouldCreateUser: true, channel: "sms" },
    })

    setLoading(false)

    if (error) {
      setError(mapAuthError(error))
      return false
    }

    setSecondsLeft(RESEND_SECONDS)
    return true
  }

  async function handlePhoneSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const normalized = toIranianMobile(phoneInput)
    if (!normalized) {
      setError(T.invalidPhone)
      return
    }
    setMobile(normalized)
    if (await sendCode(normalized)) {
      setCode("")
      setStep("code")
    }
  }

  async function handleCodeSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!mobile) {
      return
    }
    const token = toEnglishDigits(code).replace(/\D/g, "")
    if (token.length !== CODE_LENGTH) {
      setError(T.invalidCode)
      return
    }

    setError(null)
    setLoading(true)

    const { error } = await supabase.auth.verifyOtp({
      phone: `+98${mobile.slice(1)}`,
      token,
      type: "sms",
    })

    if (error) {
      setError(mapAuthError(error))
      setLoading(false)
      return
    }

    router.push("/dashboard")
    router.refresh()
  }

  function handleChangePhone() {
    setStep("phone")
    setCode("")
    setError(null)
    setSecondsLeft(0)
  }

  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle>{T.title}</CardTitle>
          <CardDescription>
            {step === "phone" ? T.phoneHint : T.codeHint}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {step === "phone" ? (
            <form onSubmit={handlePhoneSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="phone">{T.phoneLabel}</Label>
                <Input
                  id="phone"
                  type="tel"
                  inputMode="numeric"
                  autoComplete="tel"
                  dir="ltr"
                  required
                  value={phoneInput}
                  onChange={(e) => setPhoneInput(e.target.value)}
                  placeholder="09121234567"
                />
              </div>

              {error && <p className="text-sm text-destructive">{error}</p>}

              <Button type="submit" disabled={loading} className="w-full">
                {loading ? T.sending : T.sendCode}
              </Button>
            </form>
          ) : (
            <form onSubmit={handleCodeSubmit} className="space-y-4">
              <p dir="ltr" className="text-center text-sm font-medium">
                {mobile}
              </p>

              <div className="space-y-2">
                <Label htmlFor="code">{T.codeLabel}</Label>
                <Input
                  id="code"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  dir="ltr"
                  required
                  maxLength={CODE_LENGTH}
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  className="text-center tracking-widest"
                />
              </div>

              {error && <p className="text-sm text-destructive">{error}</p>}

              <Button type="submit" disabled={loading} className="w-full">
                {loading ? T.verifying : T.verify}
              </Button>

              <div className="flex items-center justify-between text-sm">
                <button
                  type="button"
                  onClick={handleChangePhone}
                  className="text-muted-foreground underline"
                >
                  {T.changePhone}
                </button>

                {secondsLeft > 0 ? (
                  <span className="text-muted-foreground">
                    {T.resendIn} {secondsLeft} {T.seconds}
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={loading || !mobile}
                    onClick={() => mobile && sendCode(mobile)}
                    className="underline"
                  >
                    {T.resend}
                  </button>
                )}
              </div>
            </form>
          )}

          <div className="mt-6 border-t pt-4 text-center">
            <Link
              href="/login/staff"
              className={buttonVariants({ variant: "outline" }) + " w-full"}
            >
              {T.staffLogin}
            </Link>
          </div>
        </CardContent>
      </Card>
    </main>
  )
}
