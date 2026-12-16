import { imagePlacement, type ImageSize, type ImageTransform } from '../../../../../shared/work-frame.mjs'

export type FramedImage = ImageSize & { src: string; transform: ImageTransform }

export function FramedPhoto({ photo, alt, lazy }: { photo: FramedImage; alt: string; lazy?: boolean }) {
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
        top: `${top * 100}%`,
        width: `${width * 100}%`,
        height: `${height * 100}%`,
        transform: `translate(-50%, -50%) rotate(${rotation}deg)`,
      }}
    />
  )
}
