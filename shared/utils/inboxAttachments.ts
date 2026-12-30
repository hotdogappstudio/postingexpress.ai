import { fileSizeText, looksLike } from './siteMedia'

/**
 * Files a staff member sends along with a reply from the admin Inbox: which kinds are taken, how large they can be,
 * the name the customer sees, and whether a file really is what its name says.
 * Nothing here talks to the network or the database, so every rule can be tested on its own
 * (scripts/test-inbox-attachments.mjs). The sending itself is in server/services/admin/inbox.ts.
 */

/** Where the files are kept. Private: only the server reads it. */
export const INBOX_ATTACH_BUCKET = 'inbox-attachments'

/**
 * The kinds of file a reply can carry. `ext` is how the file name ends. Only documents and pictures a customer can
 * open safely: no programs, no archives, no Office files that can carry macros (.doc, .xls, .docm, ...), no SVG.
 */
export const INBOX_ATTACH_TYPES = [
  { ext: 'pdf', type: 'application/pdf', label: 'PDF' },
  { ext: 'jpg', type: 'image/jpeg', label: 'JPG' },
  { ext: 'png', type: 'image/png', label: 'PNG' },
  { ext: 'gif', type: 'image/gif', label: 'GIF' },
  { ext: 'webp', type: 'image/webp', label: 'WebP' },
  { ext: 'txt', type: 'text/plain', label: 'text' },
  { ext: 'csv', type: 'text/csv', label: 'CSV' },
  { ext: 'docx', type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', label: 'Word' },
  { ext: 'xlsx', type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', label: 'Excel' },
  { ext: 'pptx', type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', label: 'PowerPoint' }
] as const satisfies readonly { ext: string; type: string; label: string }[]

export type InboxAttachType = typeof INBOX_ATTACH_TYPES[number]

/** For the file picker: what it lets a person choose. */
export const INBOX_ATTACH_ACCEPT = ['.jpeg', ...INBOX_ATTACH_TYPES.map(t => `.${t.ext}`)].join(',')
export const INBOX_ATTACH_TYPE_WORDS = 'PDF, JPG, PNG, GIF, WebP, TXT, CSV, Word (.docx), Excel (.xlsx) or PowerPoint (.pptx)'

const MB = 1024 * 1024
/** How many files one reply can carry. */
export const INBOX_ATTACH_MAX_FILES = 5
/** The largest single file, in bytes. */
export const INBOX_ATTACH_MAX_BYTES = 10 * MB
/**
 * The most all the files of one reply can weigh together, in bytes. An email grows by a third on its way, and many
 * mail services refuse one over 20 to 25 MB: 15 MB of files arrives everywhere.
 */
export const INBOX_ATTACH_TOTAL_BYTES = 15 * MB
/** The longest file name kept, in characters, with its ending. */
export const INBOX_ATTACH_NAME_MAX = 120

/**
 * The kind of a file: the end of its name decides, because browsers do not agree on what to call a file (Windows
 * calls a CSV an Excel file). A name without an ending we know falls back on what the browser said it is, which is
 * how a picture pasted from the clipboard can arrive.
 */
export function attachTypeOf(name: string, contentType = ''): InboxAttachType | undefined {
  const ext = /\.([a-z0-9]{1,5})$/i.exec(name.trim())?.[1]?.toLowerCase()
  const said = contentType.toLowerCase().split(';')[0]!.trim()
  return INBOX_ATTACH_TYPES.find(t => t.ext === (ext === 'jpeg' ? 'jpg' : ext)) ?? INBOX_ATTACH_TYPES.find(t => t.type === said)
}

/**
 * The name the customer sees on the file: the person's own name for it (any language), without the signs a file
 * name cannot have, and always with the ending of its kind. The invisible signs that turn the writing direction
 * around (U+202E and its kind) are taken out: with them a program can be given a name that reads as if it ended
 * in ".pdf".
 */
export function cleanAttachName(name: string, type: InboxAttachType): string {
  const ending = new RegExp(`\\.(${type.ext === 'jpg' ? 'jpg|jpeg' : type.ext})$`, 'i')
  const base = name.normalize('NFC')
    .replace(/[\u0000-\u001f\u007f\u200e\u200f\u202a-\u202e\u2066-\u2069\\/:*?"<>|]+/g, ' ')
    .replace(/\s+/g, ' ').trim()
    .replace(ending, '')
    .replace(/^[.\s]+|[.\s]+$/g, '')
  const room = INBOX_ATTACH_NAME_MAX - type.ext.length - 1
  return `${[...base].slice(0, room).join('').trim() || 'file'}.${type.ext}`
}

/** How many bytes from the start of a file `attachLooksLike` reads. */
export const INBOX_ATTACH_HEAD_BYTES = 8192

/**
 * True when the start of a file is what its kind always starts with, so a program cannot be sent to a customer
 * under a document's name. Word, Excel and PowerPoint files are ZIP folders. A text file has no empty (zero) bytes,
 * unless it is marked as two-byte text, which is how Excel saves "Unicode text".
 */
export function attachLooksLike(type: InboxAttachType, bytes: Uint8Array): boolean {
  const head = bytes.subarray(0, INBOX_ATTACH_HEAD_BYTES)
  if (!head.length) return false
  switch (type.ext) {
    case 'docx': case 'xlsx': case 'pptx':
      return head[0] === 0x50 && head[1] === 0x4b && head[2] === 0x03 && head[3] === 0x04
    case 'txt': case 'csv': {
      const twoByte = (head[0] === 0xff && head[1] === 0xfe) || (head[0] === 0xfe && head[1] === 0xff)
      return twoByte || !head.includes(0)
    }
    default:
      return looksLike(type.type, head)
  }
}

/** What is wrong with one chosen file, in words for the person. Empty when it can be attached. */
export function attachFileProblem(name: string, sizeBytes: number, contentType = ''): string {
  if (!attachTypeOf(name, contentType)) return `"${name}" cannot be attached. A reply can carry ${INBOX_ATTACH_TYPE_WORDS} files.`
  if (!(sizeBytes > 0)) return `"${name}" is empty.`
  if (sizeBytes > INBOX_ATTACH_MAX_BYTES) return `"${name}" is ${fileSizeText(sizeBytes)}. A file can be ${fileSizeText(INBOX_ATTACH_MAX_BYTES)} at most.`
  return ''
}

/** What is wrong with the files of one reply together, given the size of each in bytes. Empty when they can all go. */
export function attachListProblem(sizes: readonly number[]): string {
  if (sizes.length > INBOX_ATTACH_MAX_FILES) return `One reply can carry ${INBOX_ATTACH_MAX_FILES} files at most.`
  const total = sizes.reduce((n, s) => n + s, 0)
  if (total > INBOX_ATTACH_TOTAL_BYTES) return `The files are ${fileSizeText(total)} together. One reply can carry ${fileSizeText(INBOX_ATTACH_TOTAL_BYTES)} at most, or the email may not arrive.`
  return ''
}

/** A line under a message that names its files, where the files themselves do not travel (a forwarded conversation). */
export function attachedNote(names: readonly string[]): string {
  if (!names.length) return ''
  return `[${names.length === 1 ? '1 file was' : `${names.length} files were`} attached to this reply: ${names.join(', ')}]`
}
