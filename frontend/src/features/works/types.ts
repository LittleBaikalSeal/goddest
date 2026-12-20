export type Work = {
  id: string
  categoryId: string
  category: string
  title: string
  service?: string
  description?: string
  before: string | FramedImage
  after: string | FramedImage
}
import type { FramedImage } from './components/FramedPhoto'

