import type { AiPrActionType, AiPrSendMethod, AiPrSourceType, AiPrStatus } from '../utils/aiPr'
import type { PlanId } from '../utils/plans'

export interface AiPrDraft {
  id: string
  language: string
  subject: string
  body: string
  sendMethod: AiPrSendMethod
  approvedByUser: boolean
  sentAt: string | null
  followUpAt: string | null
}

export interface AiPrCheck {
  checkedAt: string
  httpStatus: number | null
  brandMentioned: boolean
  hasBacklink: boolean
  linkRel: string | null
  aiScoreBefore: number | null
  aiScoreAfter: number | null
}

export interface AiPrOpportunity {
  id: string
  url: string
  domain: string
  sourceType: AiPrSourceType
  language: string
  citationCount: number
  enginesCiting: string[]
  competitorsFound: string[]
  brandPresent: boolean
  domainRank: number | null
  lastSeenAt: string
  priorityScore: number
  actionType: AiPrActionType
  contactName: string | null
  contactEmail: string | null
  submissionUrl: string | null
  status: AiPrStatus
  draft: AiPrDraft | null
  lastCheck: AiPrCheck | null
}

export interface AiPrQuota {
  used: number
  limit: number | null
  left: number | null
}

export interface AiPrState {
  scanned: boolean
  hasAiCheck: boolean
  summary: {
    gaps: number
    draftsReady: number
    mentionsEarned: number
    backlinksVerified: number
  }
  quotas: {
    plan: PlanId
    gaps: AiPrQuota
    directoryKits: AiPrQuota
    drafts: AiPrQuota
    tracked: AiPrQuota
  }
  opportunities: AiPrOpportunity[]
}
