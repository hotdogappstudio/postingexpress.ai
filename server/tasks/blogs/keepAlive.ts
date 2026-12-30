import { keepCafe24Alive } from '../../services/connections.service'
import { keepSocialAlive } from '../../services/social/accounts.service'

// Once a day. A Cafe24 shop's connection runs out 14 days after its keys were last renewed, and they are only renewed
// when something is published. This renews the ones over a week old, so a quiet shop stays connected.
// (The other platforms' keys do not run out.)
// The same goes for the social accounts whose keys run out (Threads, X, and LinkedIn where it can be renewed).
export default defineTask({
  meta: { name: 'blogs:keepAlive', description: 'Renews the keys of connected Cafe24 shops and social accounts before they run out' },
  async run() {
    const result = await keepCafe24Alive()
    if (result.renewed || result.lapsed || result.failed) console.info('[blogs] keep alive', JSON.stringify(result))
    // One failing must not stop the other.
    const social = await keepSocialAlive().catch((err) => { console.error('[social] keep alive', (err as Error).message); return null })
    if (social && (social.renewed || social.lapsed || social.failed)) console.info('[social] keep alive', JSON.stringify(social))
    return { result: { ...result, social } }
  }
})
