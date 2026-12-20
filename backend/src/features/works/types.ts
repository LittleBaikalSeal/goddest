export type Asset = { id: string; width: number; height: number; format: 'jpeg' | 'png' | 'webp' }

export class WorkError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message)
  }
}
