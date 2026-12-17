const GANJOOR_FAAL_URL = 'https://api.ganjoor.net/api/ganjoor/hafez/faal'

export type YaldaFal = {
  title: string
  poet: string
  lines: string[]
  url: string | null
}

type GanjoorVerse = {
  text?: string
  versePosition?: number
}

type GanjoorFaalResponse = {
  id?: number
  title?: string
  fullTitle?: string
  plainText?: string
  fullUrl?: string
  urlSlug?: string
  verses?: GanjoorVerse[]
}

/** Keep thermal receipts short: 2 couplets (4 misra). */
const MAX_COUPLETS = 2

function linesFromPlainText(plainText: string): string[] {
  return plainText
    .split(/\r?\n/)
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
}

function linesFromVerses(verses: GanjoorVerse[]): string[] {
  return verses
    .map((v) => (v.text ?? '').replace(/\s+/g, ' ').trim())
    .filter(Boolean)
}

/** "غزل شمارهٔ ۴۹۰" from Ganjoor title / slug — not the poet name. */
export function ghazalCitation(payload: GanjoorFaalResponse): string {
  const title = payload.title?.trim() || ''
  if (/غزل/.test(title) && /شماره/.test(title)) return title

  const full = payload.fullTitle?.trim() || ''
  const fromFull = full.match(/غزل\s*شماره[ٔ\u200c\s]*[۰-۹0-9]+/)
  if (fromFull?.[0]) return fromFull[0].replace(/\s+/g, ' ').trim()

  const slug = payload.urlSlug?.trim() || ''
  const slugNum = slug.match(/sh(\d+)/i)?.[1]
  if (slugNum) return `غزل شمارهٔ ${slugNum}`

  if (typeof payload.id === 'number' && payload.id > 0) {
    return `غزل شمارهٔ ${payload.id}`
  }

  return title || 'غزل حافظ'
}

export function formatYaldaFal(payload: GanjoorFaalResponse, maxCouplets = MAX_COUPLETS): YaldaFal {
  const fromPlain = payload.plainText ? linesFromPlainText(payload.plainText) : []
  const fromVerses = Array.isArray(payload.verses) ? linesFromVerses(payload.verses) : []
  const lines = (fromPlain.length ? fromPlain : fromVerses).slice(0, maxCouplets * 2)

  const pathOrUrl = payload.fullUrl || (payload.urlSlug ? `/${payload.urlSlug}` : null)
  const url = pathOrUrl
    ? pathOrUrl.startsWith('http')
      ? pathOrUrl
      : `https://ganjoor.net${pathOrUrl.startsWith('/') ? '' : '/'}${pathOrUrl}`
    : null

  const citation = ghazalCitation(payload)

  return {
    title: citation,
    // Attribution under the poem must be the ghazal number, not "حافظ"
    poet: citation,
    lines,
    url,
  }
}

export async function fetchRandomHafezFaal(signal?: AbortSignal): Promise<YaldaFal> {
  const res = await fetch(GANJOOR_FAAL_URL, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal,
  })
  if (!res.ok) {
    throw new Error(`Ganjoor faal failed: HTTP ${res.status}`)
  }
  const data = (await res.json()) as GanjoorFaalResponse
  const fal = formatYaldaFal(data)
  if (fal.lines.length === 0) {
    throw new Error('Ganjoor faal returned empty poem')
  }
  return fal
}
