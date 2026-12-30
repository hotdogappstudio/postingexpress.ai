import type { ComputedRef, InjectionKey, Ref } from 'vue'

/**
 * The fixes of one report as cards sorted into levels: whose steps are shown, which fix is on which level, and the
 * ticks. Two places show fixes this way and each hands its own down: the report page, for the report it shows
 * (app/pages/app/report/[id].vue), and the fix pack panel, for the website's latest report
 * (app/components/dash/FixPackPanel.vue). The pieces that draw the cards (ReportFixList, ReportStartHere) read it
 * from here, so a fix looks and works the same in both.
 */
export interface FixView {
  /** The platform the scan found ("Shopify"), or null. */
  detected: ComputedRef<string | null>
  /** Whose steps are shown (see useGuidePlatform). */
  platform: ComputedRef<GuidePlatform>

  /** Every fix shown: all of the report's, or in the panel the ones of the area picked (Google, AI assistants). */
  fixes: ComputedRef<FixItem[]>
  /** The ones of one level, for the platform whose steps are shown. */
  atLevel: (level: FixLevel) => FixItem[]
  /** Whether this fix shows its steps opened out. The report does it for the first fix of each kind on a level. */
  opensSteps: (fix: FixItem, list: FixItem[]) => boolean
  /** There is room for two cards side by side on a wide screen (the report page). The panel is one column. */
  wide: boolean

  /** Ticks belong to the website's latest report, and to someone allowed to tick. */
  canTick: ComputedRef<boolean>
  isDone: (key: string) => boolean
  stillThere: (key: string) => boolean
  setDone: (key: string, done: boolean) => void
  saving: Ref<string>
}

const KEY: InjectionKey<FixView> = Symbol('fix-view')

export const provideFixView = (view: FixView) => provide(KEY, view)

export function useFixView(): FixView {
  const view = inject(KEY)
  if (!view) throw new Error('useFixView() is only for the fix cards of the report page and of the fix pack panel.')
  return view
}

/** The level a list of fixes is sorted by: the same rule for the report page, the panel and the PDF (see fixLevel). */
export const fixesAtLevel = (fixes: FixItem[], platform: GuidePlatform, level: FixLevel) => fixes.filter(f => fixLevel(f, platform) === level)

/**
 * How much of a level is left to do. A fix a free-trial report keeps back is still a fix to do. Where nobody can
 * tick (an older report), everything counts as open.
 */
export function fixesLeft(view: Pick<FixView, 'atLevel' | 'canTick' | 'isDone'>, level: FixLevel) {
  const list = view.atLevel(level)
  const open = view.canTick.value ? list.filter(f => f.locked || !view.isDone(f.key)) : list
  return { total: list.length, open: open.length, minutes: open.reduce((sum, f) => sum + (minutesOf(f) ?? 0), 0) }
}

/**
 * That in words: "3 fixes to do · about 15 minutes". `written`: the report has the written analysis. Without it
 * (a quick refresh, a free check) an empty level does not mean there is nothing to fix.
 */
export function fixesLeftText(left: { total: number; open: number; minutes: number }, written: boolean): string {
  if (!left.total) return written ? tx('Nothing to fix here. Nice work!') : tx('A full scan writes these fixes.')
  if (!left.open) return tx('All done')
  const count = left.open === 1 ? tx('{count} fix to do', { count: left.open }) : tx('{count} fixes to do', { count: left.open })
  return left.minutes ? `${count} · ${minutesText(left.minutes, tx)}` : count
}
