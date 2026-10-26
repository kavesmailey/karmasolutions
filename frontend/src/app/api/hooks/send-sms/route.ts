import { createHmac, timingSafeEqual } from "node:crypto"
import { NextResponse } from "next/server"

// Send SMS hook for GoTrue (Supabase Auth).
// GoTrue generates and verifies the one-time code itself; this endpoint only
// delivers it through sms.ir. Requests must carry a valid Standard Webhooks
// signature, otherwise nobody could be trusted to spend our SMS credit.

export const runtime = "nodejs"

const TOLERANCE_SECONDS = 5 * 60

type HookPayload = {
  user?: { phone?: string | null }
  sms?: { otp?: string }
}

function errorResponse(status: number, message: string) {
  return NextResponse.json(
    { error: { http_code: status, message } },
    { status },
  )
}

function verifySignature(
  rawBody: string,
  headers: Headers,
  secret: string,
): boolean {
  const id = headers.get("webhook-id")
  const timestamp = headers.get("webhook-timestamp")
  const signatureHeader = headers.get("webhook-signature")
  if (!id || !timestamp || !signatureHeader) {
    return false
  }

  const ts = Number(timestamp)
  if (!Number.isFinite(ts)) {
    return false
  }
  if (Math.abs(Date.now() / 1000 - ts) > TOLERANCE_SECONDS) {
    return false
  }

  const key = Buffer.from(
    secret.replace(/^v1,whsec_/, "").replace(/^whsec_/, ""),
    "base64",
  )
  const expected = createHmac("sha256", key)
    .update(`${id}.${timestamp}.${rawBody}`)
    .digest()

  return signatureHeader.split(" ").some((part) => {
    const [version, signature] = part.split(",")
    if (version !== "v1" || !signature) {
      return false
    }
    const given = Buffer.from(signature, "base64")
    return given.length === expected.length && timingSafeEqual(given, expected)
  })
}

// Only Iranian mobile numbers are accepted (09xxxxxxxxx or 989xxxxxxxxx).
function toIranianMobile(raw: string | null | undefined): string | null {
  if (!raw) {
    return null
  }
  const digits = raw.replace(/\D/g, "")
  if (/^989\d{9}$/.test(digits)) {
    return `0${digits.slice(2)}`
  }
  if (/^09\d{9}$/.test(digits)) {
    return digits
  }
  return null
}

export async function POST(request: Request) {
  const secret = process.env.SEND_SMS_HOOK_SECRET
  if (!secret) {
    return errorResponse(500, "Hook is not configured")
  }

  const rawBody = await request.text()
  if (!verifySignature(rawBody, request.headers, secret)) {
    return errorResponse(401, "Invalid signature")
  }

  let payload: HookPayload
  try {
    payload = JSON.parse(rawBody) as HookPayload
  } catch {
    return errorResponse(400, "Invalid body")
  }

  const mobile = toIranianMobile(payload.user?.phone)
  if (!mobile) {
    return errorResponse(400, "Only Iranian mobile numbers are supported")
  }

  const otp = payload.sms?.otp
  if (!otp || !/^\d{4,10}$/.test(otp)) {
    return errorResponse(400, "Invalid code")
  }

  const apiKey = process.env.SMS_IR_API_KEY
  const templateId = Number(process.env.SMS_IR_TEMPLATE_ID)

  if (!apiKey || !Number.isFinite(templateId) || templateId <= 0) {
    // Development only: no provider configured, print the code instead.
    if (process.env.NODE_ENV !== "production") {
      console.log(`[send-sms hook] DEV code for ${mobile}: ${otp}`)
      return NextResponse.json({})
    }
    return errorResponse(500, "SMS provider is not configured")
  }

  try {
    const response = await fetch("https://api.sms.ir/v1/send/verify", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        "x-api-key": apiKey,
      },
      body: JSON.stringify({
        mobile,
        templateId,
        parameters: [{ name: "CODE", value: otp }],
      }),
      signal: AbortSignal.timeout(10_000),
    })

    const data = (await response.json().catch(() => null)) as {
      status?: number
      message?: string
    } | null

    if (!response.ok || data?.status !== 1) {
      // Never log the key, the phone number or the code in production.
      console.error(
        "[send-sms hook] provider error",
        response.status,
        data?.status,
        data?.message,
      )
      return errorResponse(502, "Could not send SMS")
    }
  } catch (error) {
    console.error(
      "[send-sms hook] provider request failed",
      error instanceof Error ? error.message : "unknown",
    )
    return errorResponse(502, "Could not send SMS")
  }

  return NextResponse.json({})
}
