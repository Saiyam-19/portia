import { FolderTree, PanelsTopLeft, ShieldCheck } from 'lucide-react'
import type { Permission } from '@/lib/permissions'

/** The settings menu. A section shows when the admin's role allows any of its permissions. */
export const SECTIONS = [
  { id: 'site', label: 'Site Assets', icon: PanelsTopLeft, permissions: ['site:edit', 'site:publish'] },
  { id: 'sources', label: 'Source Files', icon: FolderTree, permissions: ['sources:view'] },
  { id: 'access', label: 'Access', icon: ShieldCheck, permissions: ['access:manage'] },
] as const satisfies readonly { id: string; label: string; icon: typeof ShieldCheck; permissions: readonly Permission[] }[]

export type SectionId = (typeof SECTIONS)[number]['id']

export const allowedSections = (permissions: readonly Permission[]) =>
  SECTIONS.filter(section => section.permissions.some(permission => permissions.includes(permission)))

/**
 * The settings window lives in the current page's query (`?settings=site&at=faq`), so it can be
 * linked to and closed with Back, while an open chat stays mounted behind it.
 */
function go(settings: { section: SectionId; at?: string } | null, how: 'pushState' | 'replaceState') {
  const url = new URL(window.location.href)
  url.searchParams.delete('settings')
  url.searchParams.delete('at')
  if (settings) url.searchParams.set('settings', settings.section)
  if (settings?.at) url.searchParams.set('at', settings.at)
  window.history[how](null, '', url)
}

export const openSettings = (section: SectionId) => go({ section }, 'pushState')
export const showSection = (section: SectionId, at?: string) => go({ section, at }, 'replaceState')
export const closeSettings = () => go(null, 'replaceState')
