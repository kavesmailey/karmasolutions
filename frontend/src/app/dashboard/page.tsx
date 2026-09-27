import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import SignOutButton from './sign-out-button'
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'

export default async function DashboardPage() {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login')
  }

  const { data: roleRow } = await supabase
    .from('user_roles')
    .select('role')
    .eq('user_id', user.id)
    .maybeSingle()

  const { count: categoryCount } = await supabase
    .from('categories')
    .select('*', { count: 'exact', head: true })

  return (
    <main className="mx-auto max-w-lg p-6">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <CardTitle>Dashboard</CardTitle>
          <SignOutButton />
        </CardHeader>
        <CardContent>
          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-3 text-sm">
            <dt className="font-medium text-muted-foreground">Email</dt>
            <dd>{user.email}</dd>

            <dt className="font-medium text-muted-foreground">Role</dt>
            <dd>{roleRow?.role ?? 'none'}</dd>

            <dt className="font-medium text-muted-foreground">Categories</dt>
            <dd>{categoryCount ?? 0}</dd>
          </dl>
        </CardContent>
      </Card>
    </main>
  )
}
