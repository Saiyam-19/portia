import type { SiteContent } from './content'
import type { SitePart } from './sections'

/** What Settings > Site Assets and the landing page in its preview frame say to each other. */
export const PREVIEW_PATH = '/site-preview'
export type FromPreview = 'site-preview-ready'
export type ToPreview = { type: 'site-preview'; content: SiteContent; part: SitePart }
