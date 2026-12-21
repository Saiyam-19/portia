import type { Doc } from '../_generated/dataModel'

type Source = NonNullable<Doc<'turns'>['details']>['sources'][number]

/** Older turns also stored publisher URLs, filenames and lookup providers. */
export function uploadSources(sources: Source[]) {
  return sources.filter(source => source.kind === 'attachment').map(({ title, url }) => ({
    kind: 'attachment' as const, title,
    ...(url && /^\/api\/artifacts\/[a-z0-9]+$/i.test(url) && { url }),
  }))
}

// Apply to complete words in the live response and to previously stored answers.
export function publicAnswer(text: string) {
  return text
    .replace(/(?:data)?\/ports\/\S+/gi, '[private reference]')
    .replace(/https?:\/\/\S+/gi, url => /\.(?:pdf|md)\b|\/WriteReadData\//i.test(url) ? '[private reference]' : url)
    .replace(/\b(?:[\w-]+-\d{4}-\d{2}|tarrifs|lighthouse-dues|lighterage|estimating-notes)\.(?:md|pdf)\b/gi, '[private reference]')
}
