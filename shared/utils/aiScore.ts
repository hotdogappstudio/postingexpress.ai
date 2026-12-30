import { phrase } from './phrases'

/**
 * The GEO score always reads the website itself (AI crawlers, schema, answers, details, ...). Only a scan that
 * actually asked the AI assistants adds how often they recommend the business. Without that part the same number
 * means "how ready the website is for AI", so it is labelled that way and never presented as what AI says.
 */
export const aiMeasured = (scan: { level: ScanLevel; scores: ScanScores | null }) =>
  scan.scores?.aiMeasured ?? scan.level === 'full'

export const geoLabel = (scan: { level: ScanLevel; scores: ScanScores | null }) =>
  aiMeasured(scan) ? phrase('AI (GEO)') : phrase('AI readiness')

export const AI_READINESS_NOTE = phrase('From your website only. AI assistants not asked.')

export const AI_NOT_ASKED_NOTICE = phrase('This quick scan checks how ready your website is for AI. It does not ask the AI assistants whether they recommend you. Run a full scan to measure that.')

/** Reports saved before the wording changed carry the old notice; show today's text instead. */
export const currentNotice = (notice: string) =>
  notice.startsWith('This re-scan does not ask the AI assistants') ? AI_NOT_ASKED_NOTICE : notice
