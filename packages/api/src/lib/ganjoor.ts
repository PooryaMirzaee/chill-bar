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

  return {
    title: payload.title?.trim() || 'فال حافظ',
    poet: 'حافظ',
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
