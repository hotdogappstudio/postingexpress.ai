import { telegramPostUrl } from '../../../shared/utils/socialNetworks'
import { SOCIAL_BUSY, SOCIAL_LAPSED, SOCIAL_REFUSED, socialCall, SocialError, type SocialLogin, type SocialOut, type SocialSent } from './net'

// Telegram channels. Nobody signs in: we have one bot of our own (NUXT_SOCIAL_TELEGRAM_BOT_TOKEN, from @BotFather),
// the person adds it to their channel as an administrator who may post, and tells us the channel's name.
//
// The bot's key is part of every address we call, so these calls are never written to the debug log, and an error
// never carries the address (see `quiet` in net.ts).
//
// Docs: https://core.telegram.org/bots/api

interface TelegramAnswer<T> { ok?: boolean; result?: T; description?: string; error_code?: number; parameters?: { retry_after?: number } }

/** One call to the Bot API. Gives back Telegram's answer whether it worked or not; throws only when Telegram cannot be reached. */
async function bot<T>(token: string, method: string, params: Record<string, unknown>): Promise<{ status: number; body: TelegramAnswer<T> }> {
  try {
    const res = await socialCall<TelegramAnswer<T>>('telegram', `https://api.telegram.org/bot${token}/${method}`, { json: params, quiet: true })
    return { status: res.status, body: res.body ?? {} }
  } catch (err) {
    // The address has the bot's key in it: only the kind of failure is passed on.
    throw new Error(`Telegram ${method}: ${(err as Error).name === 'TimeoutError' ? 'no answer in time' : 'could not be reached'}`)
  }
}

/** Our bot's own ID and name, or null when the key is not Telegram's. */
export async function telegramBot(token: string): Promise<{ id: number; username: string } | null> {
  const { body } = await bot<{ id?: number; username?: string }>(token, 'getMe', {})
  return body.ok && body.result?.id && body.result.username ? { id: body.result.id, username: body.result.username } : null
}

export const TELEGRAM_NOT_ADMIN = phrase('Our bot cannot post in that channel yet. In Telegram, add @{bot} to the channel as an administrator who may post messages, then try again.')
export const TELEGRAM_NOT_CHANNEL = phrase('That is a person or a group, not a channel. Enter the name of your Telegram channel, like @mychannel.')

/**
 * Checks that our bot may post in the channel, and reads the channel's ID and name. Throws a SocialError with what
 * to do when it may not: the bot is not in the channel, is not an administrator, or may not post.
 */
export async function telegramChannel(token: string, botId: number, channel: string): Promise<{ chatId: string; title: string; username: string | null }> {
  const chat = await bot<{ id?: number; type?: string; title?: string; username?: string }>(token, 'getChat', { chat_id: channel })
  if (!chat.body.ok || !chat.body.result?.id) {
    if (chat.status === 429 || chat.status >= 500) throw new SocialError(SOCIAL_BUSY, { detail: chat.body.description, status: chat.status })
    // Telegram says "chat not found" both for a name that does not exist and for a channel the bot is not in.
    throw new SocialError(TELEGRAM_NOT_ADMIN, { detail: chat.body.description, status: chat.status })
  }
  if (chat.body.result.type !== 'channel') throw new SocialError(TELEGRAM_NOT_CHANNEL)
  const member = await bot<{ status?: string; can_post_messages?: boolean }>(token, 'getChatMember', { chat_id: chat.body.result.id, user_id: botId })
  const may = member.body.ok && (member.body.result?.status === 'creator' || (member.body.result?.status === 'administrator' && member.body.result.can_post_messages === true))
  if (!may) throw new SocialError(TELEGRAM_NOT_ADMIN, { detail: member.body.description ?? `bot is "${member.body.result?.status ?? 'unknown'}"`, status: member.status })
  return { chatId: String(chat.body.result.id), title: (chat.body.result.title ?? '').trim() || channel, username: chat.body.result.username ?? null }
}

/** The most words Telegram takes under a picture. */
const CAPTION_LIMIT = 1024

/**
 * A post in the channel. With a link, Telegram shows the article as a card (with its cover) under the words.
 * Without one, the cover is sent as the post's picture when the words fit under it.
 */
export async function publishTelegram(token: string, login: SocialLogin, post: SocialOut): Promise<SocialSent> {
  const picture = !post.link && post.imageUrl && post.text.length <= CAPTION_LIMIT
  const sent = picture
    ? await bot<{ message_id?: number }>(token, 'sendPhoto', { chat_id: login.accountId, photo: post.imageUrl, caption: post.text })
    : await bot<{ message_id?: number }>(token, 'sendMessage', { chat_id: login.accountId, text: post.text })
  if (!sent.body.ok || !sent.body.result?.message_id) {
    const detail = sent.body.description ?? ''
    if (sent.status === 429 || sent.status >= 500) throw new SocialError(SOCIAL_BUSY, { detail, status: sent.status })
    // The bot was taken out of the channel, lost the right to post, or the channel is gone.
    if (sent.status === 403 || /chat not found|not enough rights|need administrator rights|bot was kicked|bot is not a member/i.test(detail)) {
      throw new SocialError(SOCIAL_LAPSED, { lapsed: true, detail, status: sent.status })
    }
    throw new SocialError(SOCIAL_REFUSED, { detail, status: sent.status })
  }
  const username = typeof login.settings.username === 'string' ? login.settings.username : null
  return { url: telegramPostUrl(login.accountId, username, sent.body.result.message_id) }
}
