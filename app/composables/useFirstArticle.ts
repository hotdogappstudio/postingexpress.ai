/**
 * Whether a website has its first written article yet. Until it has, the dashboard keeps pointing a new customer
 * from the scan to the Content tab: the "Try me" bubble in the left menu, the last step in the bell, and the card at
 * the end of a scan report.
 *
 * The server says it when the dashboard loads (`Site.hasArticle`). The list of websites is only loaded once per
 * visit, so the Content pages also say so here the moment they show a written article (`noteWritten`), and the
 * three pointers go away without a reload, the same way a finished scan is noticed from the recent scan list.
 */
export const useFirstArticle = () => {
  const { sites } = useAuth()
  const { selected } = useCurrentSite()
  /** Websites for which a written article was seen on a page during this visit. */
  const seen = useState<Record<string, boolean>>('writtenArticleSeen', () => ({}))

  const written = (domain: string) => !!sites.value.find(s => s.domain === domain)?.hasArticle || !!seen.value[domain]
  /** For the website the dashboard is showing. */
  const hasArticle = computed(() => written(selected.value))

  function noteWritten(domain: string) {
    if (domain && !seen.value[domain]) seen.value = { ...seen.value, [domain]: true }
  }

  return { hasArticle, written, noteWritten }
}
