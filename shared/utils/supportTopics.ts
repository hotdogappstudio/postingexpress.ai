import { phrase } from './phrases'

/**
 * What a question in the help bubble can be about, and which inbox handles it. The customer picks a topic,
 * the server looks up the address here (it never trusts an address sent by the browser).
 * To send a topic to someone else, change its `email`.
 * The help bubble shows each label in the reader's language; the admin Inbox shows the English.
 */
export const supportTopics = [
  { id: 'sales', label: phrase('Sales, plans or pricing'), email: 'hello@postingexpress.ai' },
  { id: 'support', label: phrase('Help with my account or website'), email: 'support@postingexpress.ai' },
  { id: 'billing', label: phrase('Billing or payment'), email: 'billing@postingexpress.ai' },
  { id: 'partnership', label: phrase('Partnership or press'), email: 'partners@postingexpress.ai' },
  { id: 'careers', label: phrase('Jobs and careers'), email: 'careers@postingexpress.ai' },
  { id: 'privacy', label: phrase('Privacy, legal or data deletion'), email: 'support@postingexpress.ai' },
  { id: 'other', label: phrase('Something else'), email: 'support@postingexpress.ai' }
] as const

export type SupportTopicId = (typeof supportTopics)[number]['id']

export const supportTopicIds = supportTopics.map(t => t.id) as [SupportTopicId, ...SupportTopicId[]]

export const getSupportTopic = (id: string) => supportTopics.find(t => t.id === id) ?? supportTopics.find(t => t.id === 'other')!
