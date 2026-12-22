import { notFound } from 'next/navigation'
import AdminSettings from '@/components/dashboard/admin-settings'
import { getCurrentUser } from '@/lib/auth/server'

export default async function SettingsPage() {
  if (!(await getCurrentUser())?.isAdmin) notFound()
  return <AdminSettings />
}
