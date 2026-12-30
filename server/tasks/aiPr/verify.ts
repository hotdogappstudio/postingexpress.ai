import { verifySentOpportunities } from '../../services/aiPr/verify'

// Weekly (see vercel.json). Re-fetches every opportunity marked as sent, records a mention check, and marks it
// listed when the brand is now on the page. Nothing is emailed or posted from here.
export default defineTask({
  meta: { name: 'aiPr:verify', description: 'Checks sent AI PR opportunities for a live mention or backlink' },
  async run() {
    const result = await verifySentOpportunities()
    if (result.checked) console.info('[ai-pr] verify', JSON.stringify(result))
    return { result }
  }
})
