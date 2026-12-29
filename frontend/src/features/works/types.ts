export type Work = {
  id: string
  categoryId: string | null
  category: string | null
  serviceIds: string[]
  title: string
  service?: string
  description?: string
  before: string | FramedImage
  after: string | FramedImage
}
import type { FramedImage } from './components/FramedPhoto'

