import { imagePlacement, type ImageSize, type ImageTransform } from '../../../../../shared/work-frame.mjs'

export type FramedImage = ImageSize & { src: string; transform: ImageTransform }

export function FramedPhoto({ photo, alt, lazy, grid }: { photo: FramedImage; alt: string; lazy?: boolean; grid?: boolean }) {
  const { left, top, width, height, rotation } = imagePlacement(photo, photo.transform)

  return (
    <img
      src={photo.src}
      alt={alt}
      loading={lazy ? 'lazy' : undefined}
      decoding={lazy ? 'async' : undefined}
      draggable={false}
      data-work-rotation={rotation}
      className="pointer-events-none absolute max-w-none select-none"
      style={{
        left: `${left * 100}%`,
        // Grid cards are wider than 10:7. Both offsets use the editor's frame width.
        top: grid ? `calc(50% + ${photo.transform.offsetY * 100}cqw)` : `${top * 100}%`,
        width: `${width * 100}%`,
        height: grid ? 'auto' : `${height * 100}%`,
        transform: `translate(-50%, -50%) rotate(${rotation}deg)`,
      }}
    />
  )
}
