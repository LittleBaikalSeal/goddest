import portrait1807 from './assets/portrait-1807.webp'
import portrait1850 from './assets/portrait-1850.webp'
import portrait1893 from './assets/portrait-1893.webp'
import portrait1936 from './assets/portrait-1936.webp'
import portrait1977 from './assets/portrait-1977.webp'
import portrait2022 from './assets/portrait-2022.webp'
import portrait2063 from './assets/portrait-2063.webp'
import portrait2102 from './assets/portrait-2102.webp'
import portrait2143 from './assets/portrait-2143.webp'
import portrait2182 from './assets/portrait-2182.webp'
import portrait2221 from './assets/portrait-2221.webp'
import portrait2260 from './assets/portrait-2260.webp'
import portrait2299 from './assets/portrait-2299.webp'
import maryam from './assets/yakubovskaya-full.webp'
import victoria from './assets/tegerlina.webp'

export type PortraitRole = 'primary' | 'secondary' | 'catalogue'
export type Placement = { x: number; y: number; scale: number }
export type PortraitPlacements = Partial<Record<PortraitRole, Placement>>

// Portrait width in head heights, and horizontal face center as a percentage of the photo.
export type SpecialistProfile = {
  id?: string
  surname: string
  given: string
  photo: string
  portraitPlacements?: PortraitPlacements
  portraitWidth: number
  faceCenter: number
  // Coordinates within the 1920 × 814 stage, for the role shown in Figma.
  homePortrait?: { role: 'primary' | 'secondary'; x: number; y: number; width: number; height: number }
  description?: string
  tags?: string[]
  videoCover?: string | null
  video?: boolean | string
  isDoctor?: boolean
  practiceStartYear?: number | null
  approximateStart?: boolean
  diplomas?: string[]
}
export const specialistProfiles: SpecialistProfile[] = [
  { surname: 'Якубовская', given: 'Марьям Маратовна', photo: maryam, homePortrait: { role: 'primary', x: 759, y: 19, width: 668, height: 1189 }, portraitWidth: 1.81, faceCenter: 49, description: 'Врач-косметолог, дерматолог, терапевт.', tags: ['Дерматолог', 'Врач-косметолог', 'Терапевт'], video: true },
  { surname: 'Тегерлина', given: 'Виктория Витальевна', photo: victoria, homePortrait: { role: 'secondary', x: 1208, y: 109, width: 629, height: 855 }, portraitWidth: 2.23, faceCenter: 48, video: true },
  { surname: 'Красноярская', given: 'Юлия Сергеевна', photo: portrait1807, portraitWidth: 2.65, faceCenter: 44, tags: ['Дерматолог', 'Врач-косметолог'], video: true },
  { surname: 'Курова', given: 'Оксана Валерьевна', photo: portrait1850, portraitWidth: 2.82, faceCenter: 36, tags: ['Врач-косметолог', 'Дерматолог'], video: true },
  { surname: 'Благовская', given: 'Юлия Викторовна', photo: portrait1893, portraitWidth: 2.22, faceCenter: 49, tags: ['Дерматолог', 'Врач-косметолог'], video: true },
  { surname: 'Мухаметжанова', given: 'Гузель Галимзановна', photo: portrait1936, portraitWidth: 2.82, faceCenter: 41, tags: ['Медицинская сестра'], video: true },
  { surname: 'Бизяева', given: 'Диана Валерьевна', photo: portrait1977, portraitWidth: 2.37, faceCenter: 62, tags: ['Дерматолог', 'Врач-косметолог', 'Педиатр'], video: true },
  { surname: 'Позднякова', given: 'Асия Ринатовна', photo: portrait2022, portraitWidth: 2.01, faceCenter: 48, tags: ['Косметолог-эстетист'], video: true },
  { surname: 'Бруква', given: 'Светлана Александровна', photo: portrait2063, portraitWidth: 2.82, faceCenter: 46, tags: ['Косметолог-эстетист'], video: true },
  { surname: 'Бугор', given: 'Нина Васильевна', photo: portrait2102, portraitWidth: 2.18, faceCenter: 47, tags: ['Косметолог', 'Медицинская сестра'], video: true },
  { surname: 'Глушенкова', given: 'Юлия Вячеславовна', photo: portrait2143, portraitWidth: 2.50, faceCenter: 46, tags: ['Медицинская сестра'], video: true },
  { surname: 'Хасянова', given: 'Алсу Ильдусовна', photo: portrait2182, portraitWidth: 1.85, faceCenter: 46, tags: ['Косметолог-эстетист'], video: true },
  { surname: 'Мударисова', given: 'Алсу Хабибуллаевна', photo: portrait2221, portraitWidth: 2.77, faceCenter: 50, tags: ['Косметолог-эстетист', 'Медицинская сестра'], video: true },
  { surname: 'Зайкина', given: 'Наталья Викторовна', photo: portrait2260, portraitWidth: 2.54, faceCenter: 45, tags: ['Медицинская сестра'], video: true },
  { surname: 'Шейерман', given: 'Майя Владимировна', photo: portrait2299, portraitWidth: 2.22, faceCenter: 45, tags: ['Косметолог-эстетист'], video: true },
]
