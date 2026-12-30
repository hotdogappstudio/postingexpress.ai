/** The one scale used for every 0-100 score: the label, the ring colour and the badge colour. */
export interface ScoreBand {
  label: string
  /** The range in words, for tooltips. */
  range: string
  /** Ring colour. */
  color: string
  /** Tailwind classes for the small label badge. */
  badge: string
}

const BANDS: { max: number; band: ScoreBand }[] = [
  { max: 30, band: { label: phrase('Low'), range: '0–30', color: '#ef4444', badge: 'bg-red-100 text-red-700' } },
  { max: 60, band: { label: phrase('Fair'), range: '31–60', color: '#f97316', badge: 'bg-orange-100 text-orange-700' } },
  { max: 80, band: { label: phrase('Good'), range: '61–80', color: '#eab308', badge: 'bg-yellow-100 text-yellow-800' } },
  { max: 100, band: { label: phrase('Very good'), range: '81–100', color: '#22c55e', badge: 'bg-green-100 text-green-700' } }
]

export const scoreBand = (value: number): ScoreBand =>
  (BANDS.find(b => value <= b.max) ?? BANDS[BANDS.length - 1]!).band
