import { z } from 'zod'
import type { SitePart } from './sections'

/**
 * Everything an admin can change on the landing page, and what it says until they do. The editor
 * under Settings > Site Assets builds its form from these schemas (title, description and limits
 * included), Convex checks drafts against them, and the landing components take their props from the
 * types. To make something editable: add a field here with its default, then use it in the component.
 *
 * Longer copy (`lines`) keeps its line breaks and turns *asterisks* into italics. See Rich.tsx.
 */

const text = (title: string, max = 120) => z.string().regex(/\S/, 'This can’t be empty').max(max, `Keep this under ${max} characters`).meta({ title })
const lines = (title: string, max = 200) => text(title, max).meta({ title, input: 'lines' })
const href = (title = 'Link') => z.string()
  .regex(/^(#[\w-]*|\/(?!\/)\S*|https:\/\/\S+|mailto:\S+)$/, 'Start with #, /, https:// or mailto:').max(500)
  .meta({ title, placeholder: '#ports or https://…' })

/** An optimised image. `avif` is only on the built-in ones; uploads are WebP. */
const image = (title: string) => z.object({
  src: z.string().max(500), srcSet: z.string().max(2000).optional(), avif: z.string().max(2000).optional(),
  width: z.number().int().positive(), height: z.number().int().positive(),
}).meta({ title, input: 'image' })

export type SiteImage = z.infer<ReturnType<typeof image>>

/** `item` names one entry, for the editor's buttons. */
const list = <T extends z.ZodType>(entry: T, { title, item, min = 0, max, description }: { title: string; item: string; min?: number; max: number; description?: string }) =>
  z.array(entry).min(min).max(max).meta({ title, item, min, max, description })

const link = z.object({ label: text('Label', 40), href: href() })
const step = (title: string) => z.object({ title: text('Title', 60), body: lines('Text') }).meta({ title })

export const DEMOS = { none: 'None', ports: 'List of ports', berths: 'Berth check', vessels: 'Vessel search', ask: 'Question and answer', current: 'Rate updates' } as const
export type Demo = keyof typeof DEMOS

export const SITE_SECTIONS = {
  hero: z.object({
    title: lines('Headline', 80),
    examples: list(text('Question', 80), { title: 'Example questions', item: 'question', min: 1, max: 10, description: 'The question box cycles through these.' }),
    files: list(z.object({ name: text('File name', 60), size: text('Size', 12) }), { title: 'Sample files', item: 'file', max: 3, description: 'Shown attached to the question box.' }),
  }),
  nav: z.object({
    links: list(link, { title: 'Links', item: 'link', max: 4 }),
    login: text('Log in button', 24),
    signup: text('Sign up button', 24),
  }),
  how: z.object({
    title: lines('Heading'),
    sub: lines('Subheading', 300),
    cards: list(z.object({
      lead: text('Bold opening', 60),
      body: lines('Text'),
      image: image('Background'),
      demo: z.enum(Object.keys(DEMOS) as [Demo, ...Demo[]]).meta({ title: 'Product demo', labels: DEMOS }),
    }), { title: 'Cards', item: 'card', min: 1, max: 8 }),
  }),
  sources: z.object({
    title: lines('Heading'),
    sub: lines('Subheading', 300),
    icons: z.object({
      pdf: image('PDF'), excel: image('Excel'), word: image('Word'), csv: image('CSV'), zip: image('Zip'), powerpoint: image('PowerPoint'),
    }).meta({ title: 'File icons', description: 'These circle the heading. Square images with a clear background work best.' }),
  }),
  journey: z.object({
    title: lines('Heading'),
    sub: lines('Subheading', 300),
    steps: z.object({
      nomination: step('Step 1'), estimate: step('Step 2'), compare: step('Step 3'), proforma: step('Step 4'),
    }).meta({ title: 'Steps' }),
    darkTitle: lines('Closing heading'),
    darkSub: lines('Closing subheading', 300),
  }),
  faq: z.object({
    title: text('Heading', 60),
    items: list(z.object({ q: text('Question', 160), a: lines('Answer', 1200) }), { title: 'Questions', item: 'question', min: 1, max: 20 }),
  }),
  closing: z.object({
    title: lines('Heading'),
    photo: image('Photo'),
    placeholder: text('Email box hint', 40),
    button: text('Button', 30),
    thanks: text('Message after sending', 60),
  }),
  footer: z.object({
    title: lines('Heading'),
    button: text('Button', 40),
    columns: list(z.object({
      title: text('Column title', 40),
      links: list(link, { title: 'Links', item: 'link', max: 8 }),
    }), { title: 'Columns', item: 'column', max: 4 }),
    colophon: lines('Small print', 300),
  }),
  meta: z.object({
    title: text('Page title', 70),
    description: lines('Description', 200),
  }),
} satisfies Record<SitePart, z.ZodType>

export type SiteContent = { [K in SitePart]: z.infer<(typeof SITE_SECTIONS)[K]> }

const widths = (path: string, type: string) => [560, 960].map(width => `${path}-${width}.${type} ${width}w`).join(', ')
const card = (name: string): SiteImage => {
  const path = `/media/how/${name}`
  return { src: `${path}-960.webp`, srcSet: widths(path, 'webp'), avif: widths(path, 'avif'), width: 960, height: 768 }
}
const icon = (name: string): SiteImage => ({ src: `/media/sources/${name}.webp`, width: 56, height: 56 })

export const DEFAULT_CONTENT: SiteContent = {
  hero: {
    title: 'Know the worth,\nbefore you berth.',
    // The Mumbai figures match the journey section's illustrative estimate.
    examples: [
      'Port costs at Mumbai for 32,450 GRT, 48 hours',
      'Compare Mumbai and Jaigarh for 30,000 GRT',
      'Pilotage and towage at Paradip',
      'Estimate a call at Kandla for IMO 9321483',
      'Berth hire at Chennai, two days alongside',
    ],
    files: [{ name: 'Ship particulars.pdf', size: '186 KB' }, { name: 'Voyage orders.pdf', size: '94 KB' }],
  },
  nav: {
    links: [{ label: 'How it works', href: '#how-it-works' }, { label: 'Ports', href: '#ports' }],
    login: 'Log in',
    signup: 'Try free',
  },
  how: {
    title: 'In port costs, speed comes from depth.',
    sub: 'Port cost estimates based on the latest published tariffs, with rate revisions applied from their effective dates.',
    cards: [
      { lead: 'Every Indian port.', body: 'Major and private, each with the scale of rates in force today.', image: card('ports'), demo: 'ports' },
      { lead: 'Berths, depths and limits.', body: 'Every berth’s depth and length, checked against your vessel.', image: card('berths'), demo: 'berths' },
      { lead: 'Any vessel, by name or IMO.', body: 'Pick her from the register; her tonnage, length and type come with her.', image: card('vessels'), demo: 'vessels' },
      { lead: 'Ask in plain words.', body: 'Berthwise answers from the tariffs it holds, and asks before it acts.', image: card('ask'), demo: 'ask' },
      { lead: 'Kept current.', body: 'When a port revises its rates, Berthwise reads the new schedule and tells you what changed.', image: card('current'), demo: 'current' },
    ],
  },
  sources: {
    title: 'Every tariff, one question away.',
    sub: 'Ask in plain words. Berthwise reads the schedules and shows its working.',
    icons: { pdf: icon('pdf'), excel: icon('excel'), word: icon('word'), csv: icon('csv'), zip: icon('zip'), powerpoint: icon('powerpoint') },
  },
  journey: {
    title: 'One port call, *start to finish.*',
    sub: 'Berthwise works the call the way your desk does, and shows its working at every step.',
    steps: {
      nomination: { title: 'Start from the nomination', body: 'Paste the email as it came. Berthwise picks out the vessel, the port and the time alongside.' },
      estimate: { title: 'Priced from the schedule', body: 'Port dues, pilotage, berth hire, towage and mooring, each traced to the clause it was read from.' },
      compare: { title: 'Compare before you commit', body: 'Name a second port and the same vessel is priced against both schedules.' },
      proforma: { title: 'Ready for your principal', body: 'The estimate becomes a proforma, line by line, before GST.' },
    },
    darkTitle: 'A proforma your principal *can check.*',
    darkSub: 'Every line lands with the clause it came from.',
  },
  faq: {
    title: 'FAQ',
    items: [
      {
        q: 'What does Berthwise do?',
        a: 'Berthwise calculates itemised port cost estimates using the latest documented tariffs. Each estimate reflects your vessel’s size and the services you need. It generates customised Pro Forma Disbursement Account (PDA) sheets for agents, shipowners and charterers. Compare itemised estimates across ports and see how each charge was calculated.',
      },
      { q: 'Currently which ports are covered?', a: 'Berthwise supports ports across India, and we continue to add more region by region.' },
      {
        q: 'What do I need to do to get an estimate?',
        a: 'Select a port and enter your vessel’s IMO number, or enter the vessel details manually. Add your port call details, including cargo type and quantity, expected stay and the services you need.',
      },
      {
        q: 'Where do rates come from?',
        a: 'The standard tariffs are derived from the latest documented tariffs of the port. However, other miscellaneous service charges are averaged from the vendors providing service at the port.',
      },
    ],
  },
  closing: {
    title: 'Plain sailing\nfor every port call',
    photo: { src: '/media/cta.webp', width: 1448, height: 1086 },
    placeholder: 'Your email',
    button: 'Get started',
    thanks: 'Thanks. We’ll be in touch.',
  },
  footer: {
    title: 'Port costs,\n*before you berth.*',
    button: 'Try a free estimate',
    columns: [
      { title: 'Product', links: [{ label: 'Estimate', href: '/login?tab=signup' }, { label: 'Compare ports', href: '#compare' }, { label: 'Ports', href: '#ports' }] },
      { title: 'Company', links: [{ label: 'About', href: '#about' }, { label: 'Contact', href: '#contact' }] },
      { title: 'Legal', links: [{ label: 'Privacy Policy', href: '#privacy' }, { label: 'Terms of Service', href: '#terms' }] },
    ],
    colophon: '© 2026 Berthwise. All rights reserved.\nPort-call costs, starting with India.',
  },
  meta: {
    title: 'Berthwise — Port costs, before you call',
    description: 'Estimate and compare port-call costs across Indian ports in minutes, from published scales of rates.',
  },
}

/** Stored sections over the defaults. One that no longer fits its schema falls back to its default. */
export function resolveContent(stored: Partial<Record<SitePart, string>>): SiteContent {
  const read = <K extends SitePart>(section: K): SiteContent[K] => {
    const value = stored[section]
    if (value === undefined) return DEFAULT_CONTENT[section]
    const parsed = SITE_SECTIONS[section].safeParse(JSON.parse(value))
    return parsed.success ? parsed.data as SiteContent[K] : DEFAULT_CONTENT[section]
  }
  return {
    hero: read('hero'), nav: read('nav'), how: read('how'), sources: read('sources'), journey: read('journey'),
    faq: read('faq'), closing: read('closing'), footer: read('footer'), meta: read('meta'),
  }
}

/** Every image a piece of content uses. */
export function imagesIn(value: unknown): SiteImage[] {
  if (typeof value !== 'object' || value === null) return []
  return 'src' in value ? [value as SiteImage] : Object.values(value).flatMap(imagesIn)
}
