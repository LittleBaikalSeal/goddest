export type ReviewMedia = { id: string; kind: 'photo' | 'video'; mime: string; width: number; height: number; url: string }
export type ReviewLimits = { photoBytes: number; videoBytes: number; photos: number; text: number; stagedHours: number }
