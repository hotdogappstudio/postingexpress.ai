/** True when the server refused a scan because it does not know the website's country yet (see createScan). The page then asks. */
export const isCountryNeeded = (err: unknown) =>
  (err as { data?: { data?: { code?: string } } } | null)?.data?.data?.code === COUNTRY_NEEDED
