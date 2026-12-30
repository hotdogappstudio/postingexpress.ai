/**
 * Attaching files to a reply in the admin Inbox.
 *
 * A file goes straight from the browser to storage, the same way as in Website → Files (our own server refuses
 * anything over 4.5 MB): the server gives the file a place and a one-time address, the browser sends it there, and
 * the reply then only names the files it carries. The server reads them back and checks them when the reply is sent.
 * Which files can go is in shared/utils/inboxAttachments.ts.
 */

/** One file in the reply box. */
export interface ReplyFile {
  key: number
  name: string
  sizeBytes: number
  /** 'sending': on its way to storage. 'ready': it goes out with the reply. 'failed': it did not arrive. */
  state: 'sending' | 'ready' | 'failed'
  /** How much of it has been sent, from 0 to 1. */
  progress: number
  /** Why it could not be attached, in words for the person. */
  problem: string
  /** What the server calls it, once it has a place there. */
  id: string | null
  /** Taken off the reply while it was still on its way: it is removed on the server as soon as the sending ends. */
  gone: boolean
}

let nextKey = 1

/** Quietly: a file that stays behind is cleared by the server a day later. */
const removeOnServer = (ticketId: string, id: string) =>
  $fetch(`/api/admin/inbox/${ticketId}/attachments/${id}`, { method: 'DELETE' }).catch(() => {})

/**
 * Starts sending one file and returns its line for the reply box at once; the line follows the sending by itself.
 * The file must have passed `attachFileProblem` already.
 */
export function attachReplyFile(ticketId: string, file: File): ReplyFile {
  const type = attachTypeOf(file.name, file.type)
  const item: ReplyFile = reactive({
    key: nextKey++, name: type ? cleanAttachName(file.name, type) : file.name, sizeBytes: file.size,
    state: 'sending', progress: 0, problem: '', id: null, gone: false
  })
  const send = async () => {
    try {
      const place = await $fetch<AdminAttachmentUpload>(`/api/admin/inbox/${ticketId}/attachments`, {
        method: 'POST', body: { name: file.name, contentType: file.type, sizeBytes: file.size }
      })
      item.id = place.attachment.id
      item.name = place.attachment.name
      await sendToStorage(place.url, file, place.attachment.contentType, (sent) => { item.progress = file.size ? Math.min(1, sent / file.size) : 1 })
      item.state = 'ready'
    } catch (err) {
      item.state = 'failed'
      item.problem = uploadProblemText(err)
    }
    // Nothing is kept of a file that did not arrive whole, or that was taken off the reply on its way.
    if (item.id && (item.gone || item.state === 'failed')) {
      removeOnServer(ticketId, item.id)
      item.id = null
    }
  }
  send()
  return item
}

/** Takes a file off a reply that has not been sent yet. */
export function removeReplyFile(ticketId: string, item: ReplyFile): void {
  item.gone = true
  // One that is still on its way is removed when the sending ends (see above).
  if (item.state === 'sending' || !item.id) return
  removeOnServer(ticketId, item.id)
  item.id = null
}
