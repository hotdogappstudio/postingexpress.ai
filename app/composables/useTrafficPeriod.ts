/**
 * The period the Traffic & Rivals page shows: a ready-made one ("3 months") or two dates picked on the calendar (see
 * shared/utils/trafficPeriod.ts). It is kept while the person moves around the dashboard, so coming back to the page
 * shows the period they left it on. A new visit starts on the usual 28 days.
 *
 * Only that page follows it. The other pages always show the last 28 days, and say so.
 */
export const useTrafficPeriod = () => useState<TrafficPeriod>('trafficPeriod', () => ({ days: TRAFFIC_DEFAULT_DAYS }))
