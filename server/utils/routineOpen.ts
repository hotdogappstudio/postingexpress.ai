import { scanRoutineReleased } from '../../shared/utils/scanRoutine'
import { MODULES_IN_DATABASE } from './standing'

/**
 * Whether the scan routine (see shared/utils/scanRoutine.ts) is open on this server: the database has its columns,
 * and either the module plans are released or this is not the live website (the same idea as modulesBuyable in
 * services/billing/picks.ts). While it is not, the page does not show the box, a routine cannot be switched on,
 * and the hourly run starts nothing.
 */
export const scanRoutineOpen = (): boolean => MODULES_IN_DATABASE && scanRoutineReleased(process.env.VERCEL_ENV === 'production')
