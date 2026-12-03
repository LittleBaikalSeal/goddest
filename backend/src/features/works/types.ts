import type { ImageTransform } from '../../../../shared/work-frame.mjs'

export type Side = 'before' | 'after'
export type Asset = { id: string; width: number; height: number; format: 'jpeg' | 'png' | 'webp' }
export type WorkPhoto = { asset: Asset; transform: ImageTransform }

export type Work = {
  id: string
  title: string
  service: string
  category: string
  description: string
  position: number
  status: 'draft' | 'published'
  consent?: boolean
  before: WorkPhoto
  after: WorkPhoto
  createdAt: string
  updatedAt: string
  revision: string
}

export class WorkError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message)
  }
}
