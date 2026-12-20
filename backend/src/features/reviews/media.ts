import type { ReviewLimits } from '../../../../shared/review-media.js'
import { maxImageBytes } from '../media/images.js'
import { maxVideoBytes } from '../media/files.js'

function limit(name: string, fallback: number, max: number) {
  const value = Number(process.env[name] ?? fallback)
  if (!Number.isSafeInteger(value) || value < 1 || value > max) throw new Error(`Проверьте ${name}: допустимо 1–${max}.`)
  return value
}
export const reviewLimits: ReviewLimits = {
  photoBytes: limit('REVIEW_PHOTO_BYTES', maxImageBytes, maxImageBytes),
  videoBytes: limit('REVIEW_VIDEO_BYTES', maxVideoBytes, maxVideoBytes),
  photos: limit('REVIEW_MAX_PHOTOS', 10, 30), text: limit('REVIEW_TEXT_LENGTH', 10000, 30000),
}
