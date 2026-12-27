import type { ReviewMedia } from './review-media.js'
export type ReviewProvider = 'yandex' | '2gis'
export type ReviewStatus = 'pending' | 'published' | 'rejected' | 'hidden'
export type ParsedReview = { externalId: string; author: string; text: string; rating: number; date: string; avatar?: string }
export type ReviewSource = { id: string; provider: ReviewProvider; branchId: string; branch: string; url: string; enabled: boolean; lastAttempt?: string; lastSuccess?: string; error?: string; imported?: number }
export type PublicReview = Omit<ParsedReview, 'externalId'> & {
  fromClinicSite?: boolean
  isDemo?: boolean
  id: string; pinPosition?: number | null; source: ReviewProvider | 'manual'; branch: string; branchId: string | null
  serviceIds: string[]; specialistIds: string[]; photos: ReviewMedia[]; video?: ReviewMedia; publishedAt?: string | null
}
export type StoredReview = PublicReview & { videoCoverId?: string | null; sourceId: string; status: ReviewStatus; revision: string }
