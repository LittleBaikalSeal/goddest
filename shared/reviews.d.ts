import type { ReviewMedia } from './review-media.js'
export type ReviewProvider = 'yandex' | '2gis'
export type ReviewStatus = 'pending' | 'published' | 'rejected'
export type ParsedReview = { externalId: string; author: string; text: string; rating: number; date: string; avatar?: string }
export type ReviewSource = { id: string; provider: ReviewProvider; contactId: string; branch: string; url: string; enabled: boolean; lastAttempt?: string; lastSuccess?: string; error?: string; imported?: number }
export type PublicReview = ParsedReview & { id: string; source: ReviewProvider | 'manual'; branch: string; sourceUrl: string; contactId?: string; photos?: ReviewMedia[]; video?: ReviewMedia; publishedAt?: string }
export type StoredReview = PublicReview & { sourceId: string; status: ReviewStatus; revision: string; contentHash: string; importedAt: string; updatedAt: string; moderatedAt?: string; createdAt?: string }
