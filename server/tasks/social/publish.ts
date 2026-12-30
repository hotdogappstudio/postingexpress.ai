import { runSocialPublish } from '../../services/social/posts.service'

// Every 5 minutes (see vercel.json). Sends the social posts whose scheduled time has come, each to the account its
// website is connected to. A post that cannot go out is marked with the reason, for the person to read in the Social tab.
export default defineTask({
  meta: { name: 'social:publish', description: 'Sends the scheduled social posts that are due' },
  async run() {
    const result = await runSocialPublish()
    if (result.due) console.info('[social] publish', JSON.stringify(result))
    return { result }
  }
})
