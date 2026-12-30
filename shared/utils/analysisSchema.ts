import { z } from 'zod'

// JSON shapes the analysis models must return. Also used to validate their answers.

const level = z.enum(['high', 'medium', 'low'])

/**
 * Where a fix is made: in the settings of the tool the website is built with, in the website's code, or by work that
 * takes weeks (content, links, reviews). The report sorts its advice into its three levels by this.
 */
const where = z.enum(['dashboard', 'code', 'ongoing'])
export type FixWhere = z.infer<typeof where>

const fix = z.object({
  title: z.string(),
  why: z.string(),
  how: z.string(),
  impact: level,
  effort: z.enum(['easy', 'medium', 'hard']),
  area: z.enum(['seo', 'geo']),
  where
})

const technicalIssue = z.object({ title: z.string(), detail: z.string(), severity: level, pages: z.array(z.string()), where })

export const freeAnalysisSchema = z.object({
  summary: z.string(),
  topFixes: z.array(fix)
})

export const seoAnalysisSchema = z.object({
  summary: z.string(),
  topFixes: z.array(fix),
  technicalIssues: z.array(technicalIssue),
  siteSettings: z.array(z.string()),
  siteStructure: z.array(z.string()),
  architecture: z.object({ suggestions: z.array(z.string()), internalLinking: z.array(z.string()) }),
  performance: z.object({ summary: z.string(), actions: z.array(z.string()) }),
  keywords: z.array(z.object({
    keyword: z.string(),
    volume: z.number().nullable(),
    intent: z.enum(['informational', 'commercial', 'transactional', 'navigational', 'local']),
    language: z.string(),
    landingPage: z.string(),
    action: z.string()
  })),
  contentIntent: z.array(z.object({ intent: z.string(), whatUsersWant: z.string(), contentToCreate: z.string() })),
  contentGuidelines: z.object({ tone: z.string(), wordCount: z.string(), structure: z.array(z.string()), mustInclude: z.array(z.string()) }),
  contentEnhancements: z.array(z.object({ page: z.string(), suggestions: z.array(z.string()) })),
  metaTags: z.array(z.object({ page: z.string(), suggestedTitle: z.string(), suggestedDescription: z.string(), reason: z.string() })),
  headerTags: z.array(z.object({ page: z.string(), issue: z.string(), suggestion: z.string() })),
  imageAlt: z.array(z.object({ page: z.string(), image: z.string(), suggestedAlt: z.string() })),
  ux: z.array(z.string())
})

export const geoAnalysisSchema = z.object({
  foundation: z.array(z.string()),
  contentStructure: z.array(z.string()),
  schemaMarkup: z.array(z.object({ type: z.string(), page: z.string(), why: z.string() })),
  faqs: z.array(z.object({ question: z.string(), answer: z.string() })),
  comparisonTable: z.object({ title: z.string(), columns: z.array(z.string()), rows: z.array(z.array(z.string())) }),
  localKeywords: z.array(z.object({ keyword: z.string(), language: z.string(), note: z.string() })),
  backlinks: z.object({ assessment: z.string(), anchorText: z.array(z.string()), linkBuilding: z.array(z.string()) }),
  visibility: z.object({ summary: z.string(), actions: z.array(z.string()) })
})

// The same two reports for a plan that leaves a part out (see PLAN_EXTRAS in plans.ts): the model is not asked for it.
export const seoAnalysisSchemaNoUx = seoAnalysisSchema.omit({ ux: true })
export const geoAnalysisSchemaNoBacklinks = geoAnalysisSchema.omit({ backlinks: true })

/** `where` is missing in reports made before the report had levels, and in our own standard advice. */
export type ScanFix = Omit<z.infer<typeof fix>, 'where'> & { where?: FixWhere }
export type TechnicalIssue = Omit<z.infer<typeof technicalIssue>, 'where'> & { where?: FixWhere }
/**
 * A picture without a description. `src` is the picture's address, so the report can show it. The model is not
 * asked for it: the scan adds it from what it read on the page (server/services/scan/imageAlt.ts). Reports made
 * before 26 December 2026 have none.
 */
export type ImageAltRow = z.infer<typeof seoAnalysisSchema>['imageAlt'][number] & { src?: string }
/** `ux` is missing in a report whose plan has no UX suggestions. */
export type SeoAnalysis = Omit<z.infer<typeof seoAnalysisSchemaNoUx>, 'topFixes' | 'technicalIssues' | 'imageAlt'>
  & { topFixes: ScanFix[]; technicalIssues: TechnicalIssue[]; imageAlt: ImageAltRow[] }
  & Partial<Pick<z.infer<typeof seoAnalysisSchema>, 'ux'>>
/** `backlinks` is missing in a report whose plan has no backlink analysis. */
export type GeoAnalysis = z.infer<typeof geoAnalysisSchemaNoBacklinks> & Partial<Pick<z.infer<typeof geoAnalysisSchema>, 'backlinks'>>
