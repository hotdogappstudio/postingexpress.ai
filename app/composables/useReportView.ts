import type { ComputedRef, InjectionKey, Ref } from 'vue'
import type { FixView } from './useFixView'

/**
 * What the five parts of the report page share (app/components/report/*): the report they draw, the trial blur, the
 * platform whose steps are shown, and the fixes with their ticks. The page puts it together once
 * (app/pages/app/report/[id].vue) and hands it down, so each part is only the layout of its own boxes.
 *
 * The fixes and their ticks are a FixView (see useFixView): the fix pack panel shows the same cards without the
 * rest of a report around them.
 */
export interface ReportView extends FixView {
  scan: ComputedRef<ScanView>
  r: ComputedRef<ScanReport>
  seo: ComputedRef<ScanReport['analysis']['seo']>
  geo: ComputedRef<ScanReport['analysis']['geo']>
  v: ComputedRef<ScanReport['visibility']>
  /** A free-trial report: the server sent filler for the second half of every list. */
  locked: ComputedRef<boolean>
  /** The class that blurs item `i` of a list with `total` items on a free-trial report. */
  lb: (i: number, total: number) => string
  /** The plan the report was read on leaves this part out (see PLAN_EXTRAS). */
  leftOut: (part: PlanExtra) => boolean
  /** The account's own plan has this part: the report only lacks it because its scan ran on a smaller plan. */
  inMyPlan: (part: PlanExtra) => boolean
  myPlan: ComputedRef<PlanId>
  /**
   * The account does not hold SEO & GEO Scan (it kept AI Content alone, and its earlier reports). What the report
   * lacks is then not opened by subscribing or by a bigger plan, but by adding SEO & GEO Scan.
   */
  noScan: ComputedRef<boolean>
  /** What a size is called to this account: "Growth", or "SEO & GEO Scan Growth" for an account sold in separate plans. */
  sizeName: (size: PlanId) => string
  subscribing: Ref<boolean>
  subscribe: () => void

  /** The name to say in a sentence: the detected platform while its own steps are shown, or the one chosen. */
  platformName: ComputedRef<string>

  /** What the platform does not allow (see blockedFixes). */
  blocked: ComputedRef<BlockedFix[]>
  /**
   * The technical issues of one level, each with its place in the full list (for the trial blur). An issue without
   * a level (reports made before the levels) counts as a code change: most of them are.
   */
  issuesAt: (level: Exclude<FixLevel, 'blocked'>) => { t: TechnicalIssue; i: number }[]

  /** This is the newest finished report of its website, and where that one is when it is not. */
  isLatest: ComputedRef<boolean>
  latestId: ComputedRef<string | null>
}

const KEY: InjectionKey<ReportView> = Symbol('report-view')

/** Hands the view down to the parts of the report, and its fixes to the fix cards inside them. */
export const provideReportView = (view: ReportView) => {
  provide(KEY, view)
  provideFixView(view)
}

export function useReportView(): ReportView {
  const view = inject(KEY)
  if (!view) throw new Error('useReportView() is only for the parts of the report page.')
  return view
}

/** The words for the fixed values a report carries. A value that is not listed is shown as it came. */
export const REPORT_IMPACT_LABEL: Record<string, string> = { high: phrase('high impact'), medium: phrase('medium impact'), low: phrase('low impact') }
export const REPORT_EFFORT_LABEL: Record<string, string> = { easy: phrase('easy'), medium: phrase('medium'), hard: phrase('hard') }
export const REPORT_SEVERITY_LABEL: Record<string, string> = { high: phrase('high'), medium: phrase('medium'), low: phrase('low') }
export const reportSeverityTone = (s: string) => s === 'high' ? 'bg-rose-100 text-rose-700' : s === 'medium' ? 'bg-amber-100 text-amber-800' : 'bg-zinc-100 text-zinc-600'

/** The colour of a part's label ("Level 1"), wherever the part is named: the report, the fix pack and Home. */
export const REPORT_PART_TONE: Record<ReportPartId, string> = {
  facts: 'bg-zinc-900 text-white',
  level1: 'bg-emerald-600 text-white',
  level2: 'bg-amber-500 text-white',
  level3: 'bg-primary text-white',
  reference: 'bg-zinc-200 text-zinc-700'
}

/** The short name of a level, for the pill on a piece of advice ("Level 1"). */
export const FIX_LEVEL_LABEL: Record<Exclude<FixLevel, 'blocked'>, { label: string; part: ReportPartId }> = {
  dashboard: { label: phrase('Level 1'), part: 'level1' },
  code: { label: phrase('Level 2'), part: 'level2' },
  ongoing: { label: phrase('Level 3'), part: 'level3' }
}
