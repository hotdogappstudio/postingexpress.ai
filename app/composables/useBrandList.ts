/**
 * The brands of the account. One shared answer for the Brands page, Home and the bell in the top bar, so a brand that
 * is added or filled in on one of them shows on the others too.
 */
export const useBrandList = (options: { lazy?: boolean, server?: boolean, immediate?: boolean } = {}) =>
  useFetch<BrandList>('/api/brands', { key: 'brand-list', ...options })
