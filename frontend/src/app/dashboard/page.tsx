import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import SignOutButton from './sign-out-button'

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
    <main className="mx-auto max-w-lg space-y-4 p-6">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Dashboard</h1>
        <SignOutButton />
      </div>

      <dl className="space-y-2 text-sm">
        <div>
          <dt className="font-medium">Email</dt>
          <dd>{user.email}</dd>
        </div>
        <div>
          <dt className="font-medium">Role</dt>
          <dd>{roleRow?.role ?? 'none'}</dd>
        </div>
        <div>
          <dt className="font-medium">Categories</dt>
          <dd>{categoryCount ?? 0}</dd>
        </div>
      </dl>
    </main>
  )
}
