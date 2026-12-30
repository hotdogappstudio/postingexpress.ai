import { phrase } from './phrases'
import type { RagIssue, RagPageReason, RagQuestion } from '../types/scan'

/**
 * The words for "How AI reads your landing pages" (see server/services/scan/rag.ts), shared by the report page and
 * the PDF. English here; each is shown with tx() or say().
 */

/** What is wrong with a passage, in the order the report lists it. */
export const RAG_ISSUES: readonly RagIssue[] = ['context', 'opening', 'fact', 'short', 'long', 'heading']

export const RAG_ISSUE_LABEL: Record<RagIssue, string> = {
  context: phrase('Does not say who or what it is about'),
  opening: phrase('First sentence does not say what it is about'),
  fact: phrase('No number, price or place'),
  short: phrase('Too short to quote'),
  long: phrase('Too long to quote whole'),
  heading: phrase('No clear heading')
}

/** Why a page was read. */
export const RAG_REASON_LABEL: Record<RagPageReason, string> = {
  home: phrase('Homepage'),
  cited: phrase('Cited by AI'),
  ranked: phrase('Ranks on Google'),
  linked: phrase('Linked from your homepage')
}

export const RAG_VERDICT_LABEL: Record<RagQuestion['verdict'], string> = {
  answers: phrase('Answers it'),
  partly: phrase('Partly answers it'),
  missing: phrase('No answer on these pages')
}
