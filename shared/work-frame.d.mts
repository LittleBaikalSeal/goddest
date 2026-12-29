export type ImageSize = { width: number; height: number }
export type ImageTransform = { offsetX: number; offsetY: number; scale: number; rotation: number }

export const frameHeight: number
export const frameAspectRatio: string
export const maxZoom: number
export const defaultTransform: Readonly<ImageTransform>
export function minimumScale(image: ImageSize, rotation: number): number
export function offsetRanges(image: ImageSize, transform: ImageTransform): {
  horizontal: { min: number; max: number }
  vertical: { min: number; max: number }
}
export function constrainTransform(image: ImageSize, transform: ImageTransform): ImageTransform
export function fillsFrame(image: ImageSize, transform: ImageTransform): boolean
export function imagePlacement(image: ImageSize, transform: ImageTransform): {
  left: number; top: number; width: number; height: number; rotation: number
}
