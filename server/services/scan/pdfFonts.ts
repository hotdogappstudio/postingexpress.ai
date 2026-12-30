/**
 * Fonts for scan-report PDFs. Helvetica cannot draw Chinese, Japanese, Korean, Thai, or Vietnamese
 * diacritics. Those languages use Noto **TTF** files (PDFKit mishandles many CJK OTFs).
 *
 * Load order: npm @reogrid packages → server/assets/fonts on disk → Nitro serverAssets.
 * Packages are the reliable path on Vercel; disk/assets cover local and packed builds.
 */
import { existsSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import type { UiLanguageCode } from '../../../shared/utils/uiLanguages'

const require = createRequire(import.meta.url)
const FONT_DIR = join(process.cwd(), 'server', 'assets', 'fonts')

/**
 * Languages that need a Noto TTF instead of Helvetica. Keep filenames in sync with
 * scripts/fetch-pdf-fonts.mjs and the @reogrid font-* packages.
 */
const FONT_FILE: Partial<Record<UiLanguageCode, string>> = {
  'zh-tw': 'NotoSansTC-Regular.ttf',
  'zh-cn': 'NotoSansSC-Regular.ttf',
  jp: 'NotoSansJP-Regular.ttf',
  kr: 'NotoSansKR-Regular.ttf',
  th: 'NotoSansThai-Regular.ttf',
  vi: 'NotoSans-Regular.ttf'
}

/** npm package paths for the CJK faces (traced into the server bundle when resolved). */
const FONT_PKG: Partial<Record<UiLanguageCode, string>> = {
  'zh-tw': '@reogrid/font-tc/NotoSansTC-Regular.ttf',
  'zh-cn': '@reogrid/font-sc/NotoSansSC-Regular.ttf',
  jp: '@reogrid/font-jp/NotoSansJP-Regular.ttf',
  kr: '@reogrid/font-kr/NotoSansKR-Regular.ttf'
}

/** Every live UI language that must register a Noto file for PDF labels to stay readable. */
export const PDF_FONT_LANGUAGES = Object.keys(FONT_FILE) as UiLanguageCode[]

export type PdfFontPair = { regular: string; bold: string }

export function pdfFontNames(language: UiLanguageCode | null | undefined): PdfFontPair {
  if (language && FONT_FILE[language]) return { regular: 'ReportBody', bold: 'ReportBody' }
  return { regular: 'Helvetica', bold: 'Helvetica-Bold' }
}

function toBuffer(raw: unknown): Buffer | null {
  if (raw == null) return null
  if (Buffer.isBuffer(raw)) return raw
  if (raw instanceof ArrayBuffer) return Buffer.from(raw)
  if (raw instanceof Uint8Array) return Buffer.from(raw)
  if (typeof raw === 'string') {
    // Nitro / unstorage often keeps binary serverAssets as base64 strings.
    if (raw.length > 100) {
      try {
        const b64 = Buffer.from(raw, 'base64')
        if (b64.length > 1000) return b64
      } catch { /* not base64 */ }
    }
    return null
  }
  if (typeof raw === 'object' && raw !== null && 'data' in raw) {
    const data = (raw as { data: unknown }).data
    if (Array.isArray(data)) return Buffer.from(data)
    if (data instanceof ArrayBuffer) return Buffer.from(data)
    if (data instanceof Uint8Array) return Buffer.from(data)
  }
  return null
}

async function loadFontBytes(file: string, language: UiLanguageCode): Promise<Buffer | null> {
  const pkg = FONT_PKG[language]
  if (pkg) {
    try {
      const resolved = require.resolve(pkg)
      if (existsSync(resolved)) return readFileSync(resolved)
    } catch { /* package not installed */ }
  }

  for (const path of [
    join(FONT_DIR, file),
    join(process.cwd(), 'assets', 'fonts', file),
    // Nitro sometimes runs with cwd at .output/server
    join(process.cwd(), 'server', 'assets', 'fonts', file),
    join(process.cwd(), '..', 'server', 'assets', 'fonts', file)
  ]) {
    if (existsSync(path)) return readFileSync(path)
  }

  try {
    const { useStorage } = await import('nitropack/runtime')
    const raw = await useStorage('assets:pdfFonts').getItemRaw(file)
    const buf = toBuffer(raw)
    if (buf) return buf
    // Some builds key assets without extension or under a nested path.
    const alt = await useStorage('assets:pdfFonts').getItemRaw(file.replace(/\.ttf$/i, ''))
    return toBuffer(alt)
  } catch {
    return null
  }
}

/**
 * Registers the Noto TTF for `language` when needed. Falls back to Helvetica if the file is missing
 * (Latin stays readable; CJK would not).
 */
export async function registerPdfFonts(
  doc: PDFKit.PDFDocument,
  language: UiLanguageCode | null | undefined
): Promise<PdfFontPair> {
  const file = language ? FONT_FILE[language] : undefined
  if (!file || !language) return pdfFontNames(null)
  const buf = await loadFontBytes(file, language)
  if (!buf) {
    console.error(`[scan pdf] missing font ${file} for ${language}; labels will be unreadable`)
    return pdfFontNames(null)
  }
  try {
    doc.registerFont('ReportBody', buf)
    return { regular: 'ReportBody', bold: 'ReportBody' }
  } catch (err) {
    console.error('[scan pdf] font register failed', (err as Error).message)
    return pdfFontNames(null)
  }
}

export const pdfFontFileFor = (language: UiLanguageCode) => FONT_FILE[language] ?? null
