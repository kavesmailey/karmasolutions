import { StaffLoginForm } from "@/components/staff-login-form"

export const dynamic = "force-dynamic"

export default function StaffLoginPage() {
  return (
    <StaffLoginForm showVendorLink={process.env.VENDOR_LOGIN_ENABLED === "1"} />
  )
}
