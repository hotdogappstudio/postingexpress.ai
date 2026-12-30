/**
 * Whether the pages sell the modules (SEO & GEO Scan, AI Content, Social Publish) instead of the plans from before
 * them. True once the module plans are released (MODULE_PLANS_RELEASED in shared/utils/modules.ts), and before
 * that everywhere but on the live website, so the new pages can be looked at and rehearsed. It is the same answer
 * the server gives when it is asked to sell a module (modulesBuyable in server/services/billing/picks.ts).
 *
 * The server fills it in for every page it sends (plugins/moduleSales.server.ts). A page only reads it.
 */
export const useModuleSales = () => useState<boolean>('module-sales', () => MODULE_PLANS_RELEASED)
