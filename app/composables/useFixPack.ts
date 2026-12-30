import type { FixView } from './useFixView'

export type FixArea = 'all' | 'seo' | 'geo'
/** The levels the fix pack is laid out in (see FIX_LEVEL_LABEL). */
export type FixPackLevel = Exclude<FixLevel, 'blocked'>

/**
 * The fix pack for the selected website: the fixes from its latest scan, with the ones someone ticked as done.
 * One panel shows it (components/dash/FixPackPanel.vue); any page opens it with `openFixPack()`.
 */
export const useFixPack = () => {
  const { selected } = useCurrentSite()
  const { scan, mode, reload } = useSiteScan()
  // `level`: the level the panel goes to when it opens (Home's "What to fix first" opens it at one). The panel
  // forgets it once it is there.
  const panel = useState('fixPack', () => ({ open: false, area: 'all' as FixArea, level: null as FixPackLevel | null }))

  // tx puts our own titles and explanations in the reader's language (see buildFixPack).
  const fixes = computed(() => mode.value === 'real' && scan.value ? buildFixPack(scan.value, tx) : [])

  // Kept together with the website they were asked for. The panel lives in the layout and is not started again
  // when another website is chosen, so while that website's ticks are on their way the last website's must not
  // show on its fixes.
  const { data: saved, status: ticksStatus } = useAsyncData(
    'fix-status',
    async () => {
      const domain = selected.value
      return { domain, ticks: domain ? await $fetch<FixStatus[]>('/api/fixes', { query: { domain } }) : [] }
    },
    { watch: [selected], default: () => ({ domain: '', ticks: [] as FixStatus[] }), server: false, lazy: true }
  )
  const ticks = computed({
    get: () => saved.value.domain === selected.value ? saved.value.ticks : [],
    set: (list) => { saved.value = { domain: selected.value, ticks: list } }
  })
  const doneAt = computed(() => new Map(ticks.value.map(t => [t.key, t.doneAt])))
  const isDone = (key: string) => doneAt.value.has(key)

  /** Ticked before the latest scan started, and that scan still found it. */
  const stillThere = (key: string) => {
    const at = doneAt.value.get(key)
    return !!at && isVerifiable(key) && !!scan.value && new Date(at) < new Date(scan.value.createdAt)
  }
  /** Ticked before the latest scan started, and that scan no longer found it. */
  const confirmed = computed(() => {
    const started = scan.value ? new Date(scan.value.createdAt) : null
    const keys = new Set(fixes.value.map(f => f.key))
    return ticks.value.filter(t => isVerifiable(t.key) && !keys.has(t.key) && started && new Date(t.doneAt) < started).map(t => t.key)
  })

  const inArea = (area: FixArea) => fixes.value.filter(f => area === 'all' || f.area === area)
  const openCount = (area: FixArea = 'all') => inArea(area).filter(f => !f.locked && !isDone(f.key)).length

  const saving = ref('')
  const error = ref('')
  async function setDone(key: string, done: boolean) {
    const before = ticks.value
    error.value = ''
    saving.value = key
    ticks.value = done ? [...before.filter(t => t.key !== key), { key, doneAt: new Date().toISOString() }] : before.filter(t => t.key !== key)
    try {
      await $fetch('/api/fixes', { method: 'POST', body: { domain: selected.value, key, done } })
    } catch (err) {
      ticks.value = before
      error.value = apiErrorMessage(err)
    } finally {
      saving.value = ''
    }
  }

  /** Opens the panel on the fixes of one area, at its top or at one of its levels. */
  const openFixPack = (area: FixArea = 'all', level: FixPackLevel | null = null) => { panel.value = { open: true, area, level } }
  const closeFixPack = () => { panel.value = { ...panel.value, open: false, level: null } }

  return { panel, scan, mode, reload, fixes, ticksStatus, isDone, stillThere, confirmed, inArea, openCount, setDone, saving, error, openFixPack, closeFixPack }
}

/** One level of the fix pack in short: its name, its heading and how much of it is left to do. */
export interface FixLevelSummary {
  level: FixPackLevel
  /** "Level 1", in English (show it with tx). */
  label: string
  part: ReportPartId
  /** How many fixes the level has, done or not. */
  total: number
  /** The heading, in the reader's language. Level 1 names the tool the website is built with, as in the report. */
  title: string
  /** What is left, in the reader's language: "48 fixes to do · about 2 hours". */
  left: string
}

/**
 * The three levels in short, for a list of fixes. The fix pack panel shows them above its levels and Home shows
 * them in "What to fix first", so both count the same way.
 *
 * - view: the fixes of each level and their ticks (see useFixView).
 * - platformName: the tool the website is built with, or '' when nobody could name it.
 * - written: the report has the written analysis (see fixesLeftText).
 */
export function fixLevelSummaries(view: Pick<FixView, 'atLevel' | 'canTick' | 'isDone'>, platformName: string, written: boolean): FixLevelSummary[] {
  return (['dashboard', 'code', 'ongoing'] as const).map((level) => {
    const { label, part } = FIX_LEVEL_LABEL[level]
    const left = fixesLeft(view, level)
    return {
      level, label, part, total: left.total,
      title: partTitle(part, level === 'dashboard' ? platformName : null, tx),
      // Level 3 is ongoing work with no end: with none of the scan's top fixes on it, there is nothing to count.
      left: level === 'ongoing' && !left.total ? tx('Ongoing work. Results take weeks.') : fixesLeftText(left, written)
    }
  })
}

/**
 * The three levels in short for every fix of the selected website's latest report, for a page that names the
 * levels without showing the fixes (Home).
 *
 * - pack: the page's own useFixPack(), so the ticks are fetched once.
 */
export function useFixLevels(pack: Pick<ReturnType<typeof useFixPack>, 'scan' | 'fixes' | 'isDone'>) {
  const { selected } = useCurrentSite()
  const { can } = useCan()
  const detected = computed(() => pack.scan.value?.report?.facts.platform ?? null)
  const { platform, platformName } = useGuidePlatform(selected, detected)
  const canTick = computed(() => can('fixes.mark'))
  return computed(() => fixLevelSummaries(
    { atLevel: level => fixesAtLevel(pack.fixes.value, platform.value, level), canTick, isDone: pack.isDone },
    platformName.value,
    !!pack.scan.value?.report?.analysis.seo
  ))
}
