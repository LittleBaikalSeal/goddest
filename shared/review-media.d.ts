export type ReviewMedia = { id: string; url: string; cover?: string | null; vk?: string } & (
  | { kind: 'photo'; mime: string; width: number; height: number }
  | { kind: 'video'; mime?: string; width?: number; height?: number }
)
export type ReviewLimits = { photoBytes: number; videoBytes: number; photos: number; text: number }
