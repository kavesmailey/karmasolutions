import { StaffLoginForm } from "@/components/staff-login-form"
import { VendorLoginForm } from "@/components/vendor-login-form"

// The vendor sign-in is the default entry only while it is switched on
// (VENDOR_LOGIN_ENABLED=1). Staff always have /login/staff.
export const dynamic = "force-dynamic"

export default function LoginPage() {
  return process.env.VENDOR_LOGIN_ENABLED === "1" ? (
    <VendorLoginForm />
  ) : (
    <StaffLoginForm showVendorLink={false} />
  )
}
