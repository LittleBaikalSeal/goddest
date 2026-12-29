import type { Source } from './VideoEditor'

export type Placement = Source & { title?: string; description?: string; published?: boolean }
export type Row = Placement & { slot: number }

export function videoRows(clips: Placement[] = []): Row[] {
  return clips.map((clip, slot) => ({ ...clip, slot }))
}

export function videoFields(rows: Row[]) {
  return rows.map(({ assetId, videoId, vk, coverId, title, description, published }) => ({
    kind: 'video', assetId, videoId, vk, coverId, title, description, published: !!published,
  }))
}
