'use client'

import { useState } from 'react'
import dynamic from 'next/dynamic'
import { useSearchParams } from 'next/navigation'
import { useQuery } from 'convex/react'
import { api } from '../../../../convex/_generated/api'
import { allowedSections } from './navigation'

const SettingsDialog = dynamic(() => import('./settings-dialog'), { ssr: false })

/** The admin site's settings window. Which sections it has follows the admin's role as it changes. */
export default function Settings() {
  const user = useQuery(api.auth.getCurrentUser, {})
  const requested = useSearchParams().get('settings')
  const sections = allowedSections(user?.permissions ?? [])
  const section = requested === null ? undefined : sections.find(item => item.id === requested) ?? sections[0]
  // Kept once opened, and showing its last section while it closes, so it can animate out.
  const [last, setLast] = useState(section)
  if (section && section !== last) setLast(section)
  if (!last || !sections.length) return null
  return <SettingsDialog open={section !== undefined} sections={sections} section={section ?? last} permissions={user!.permissions} />
}
