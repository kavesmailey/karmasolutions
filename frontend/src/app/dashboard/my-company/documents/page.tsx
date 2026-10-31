import { redirect } from "next/navigation"
import { getCurrentUserWithRole } from "@/lib/auth"
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"

export default async function DocumentsPage() {
  const currentUser = await getCurrentUserWithRole()

  if (!currentUser) {
    redirect("/vendor")
  }
  if (currentUser.role !== "vendor") {
    redirect("/dashboard")
  }

  return (
    <div className="mx-auto max-w-3xl">
      <Card>
        <CardHeader>
          <CardTitle>رزومه و کاتالوگ</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">
            این بخش به‌زودی اضافه می‌شود.
          </p>
        </CardContent>
      </Card>
    </div>
  )
}
