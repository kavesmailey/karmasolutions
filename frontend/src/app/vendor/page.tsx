import { redirect } from "next/navigation"

// Old address: the vendor sign-in now lives at /login.
export default function VendorRedirectPage() {
  redirect("/login")
}
