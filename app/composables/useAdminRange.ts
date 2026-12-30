interface SavedRange { preset: AdminPreset; from?: string; to?: string; bucket?: AdminBucket; compare: boolean }

/**
 * The period every admin report looks at. It is shared by all admin pages and remembered between visits, so picking
 * "Last month" on Sales still applies on Overview. Days are in the viewer's own time zone.
 */
export const useAdminRange = () => {
  const cookie = useCookie<SavedRange>('sx_admin_range', {
    default: () => ({ preset: '30d', compare: true }), maxAge: 60 * 60 * 24 * 90, sameSite: 'lax', path: '/admin'
  })
  // One shared value, so the picker and the page it sits on change in the same instant. The cookie only remembers it.
  const state = useState<SavedRange>('admin-range', () => ({ ...cookie.value }))
  const saved = computed<SavedRange>({
    get: () => state.value,
    set: (v) => { state.value = v; cookie.value = v }
  })
  const tz = import.meta.client ? Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC' : 'UTC'

  const preset = computed<AdminPreset>(() => (isAdminPreset(saved.value?.preset) ? saved.value.preset : '30d'))
  const range = computed<AdminRange>(() => {
    const s = saved.value
    if (preset.value === 'custom' && isDay(s.from) && isDay(s.to) && s.from <= s.to) return { from: s.from, to: s.to }
    return presetRange(preset.value === 'custom' ? '30d' : preset.value, todayIn(tz))
  })
  const buckets = computed(() => allowedBuckets(range.value))
  const bucket = computed<AdminBucket>(() =>
    saved.value.bucket && buckets.value.includes(saved.value.bucket) ? saved.value.bucket : defaultBucket(range.value))
  const compare = computed(() => saved.value.compare !== false)
  const label = computed(() => ADMIN_PRESETS.find(p => p.id === preset.value)?.label ?? 'Custom')

  /** What every report request sends along. */
  const query = computed(() => ({ from: range.value.from, to: range.value.to, tz, bucket: bucket.value, compare: compare.value ? '1' : '0' }))

  const setPreset = (id: Exclude<AdminPreset, 'custom'>) => { saved.value = { preset: id, compare: compare.value } }
  const setCustom = (from: string, to: string) => { saved.value = { preset: 'custom', from, to, compare: compare.value } }
  const setBucket = (b: AdminBucket) => { saved.value = { ...saved.value, bucket: b } }
  const setCompare = (on: boolean) => { saved.value = { ...saved.value, compare: on } }

  return { tz, preset, range, bucket, buckets, compare, label, query, setPreset, setCustom, setBucket, setCompare }
}
