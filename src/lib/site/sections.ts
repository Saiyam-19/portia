/**
 * The landing page's editable parts, in page order. `anchor` is where each sits on the page. What
 * they hold is in content.ts, which is kept apart because it brings zod with it.
 */
export const SITE_PARTS = {
  hero: { title: 'Hero', anchor: '#top' },
  nav: { title: 'Navigation', anchor: '#top' },
  how: { title: 'How it works', anchor: '#how-it-works' },
  sources: { title: 'Tariff sources', anchor: '#ports' },
  journey: { title: 'Port call journey', anchor: '#journey' },
  faq: { title: 'FAQ', anchor: '#faq' },
  closing: { title: 'Closing card', anchor: '#access' },
  footer: { title: 'Footer', anchor: '#footer' },
  meta: { title: 'Search listing', anchor: '#top' },
} as const

export type SitePart = keyof typeof SITE_PARTS
export const SITE_PART_IDS = Object.keys(SITE_PARTS) as SitePart[]
