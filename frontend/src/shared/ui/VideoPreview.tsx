import { useState, type ReactNode } from 'react'
import play from '../assets/play-large.svg'
import { VideoDialog } from './VideoDialog'
import './VideoPreview.css'

export function VideoPreview({ src, title, cover, className, children }: {
  src: string; title: string; cover?: string | null; className: string; children?: ReactNode
}) {
  const [open, setOpen] = useState(false)
  return <>
    <button type="button" className={'video-preview ' + className} aria-label={'Смотреть видео — ' + title}
      aria-haspopup="dialog" onClick={() => setOpen(true)}>
      {cover && <img className="video-poster" src={cover} loading="lazy" alt="" />}
      {children}
      <span className="video-preview-play"><img src={play} alt="" /></span>
    </button>
    {open && <VideoDialog src={src} title={title} onClose={() => setOpen(false)} />}
  </>
}
