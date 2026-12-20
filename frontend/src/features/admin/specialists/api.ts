import type { PortraitPlacements } from '../../specialists'

export type Tag = { id: string; title: string; revision: string; position: number }
export type Fields = {
  surname: string; given: string; description: string; position: number
  portraitId: string | null; videoAssetId: string | null
  portraitPlacements: PortraitPlacements
  portraitWidth: number; faceCenter: number
  homePortrait: { role: 'primary' | 'secondary'; x: number; y: number; width: number; height: number } | null
  specializationIds: string[]; branchIds: string[]
}
export type Specialist = Fields & { id: string; revision: string; status: 'draft' | 'published' | 'hidden'; tags: string[] }
