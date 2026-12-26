import { useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { vkEmbed } from '../../../../shared/vk-video.mjs'
import './VideoDialog.css'

type Props = { src: string; title: string; onClose: () => void; onError?: () => void }

export function VideoDialog({ src, title, onClose, onError }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const [aspect, setAspect] = useState(16 / 9)
  const [closing, setClosing] = useState(false)
  const embed = vkEmbed(src)
  const [unavailable, setUnavailable] = useState(() => !!embed && !navigator.onLine)

  useLayoutEffect(() => {
    const dialog = ref.current!
    const trigger = document.activeElement
    dialog.showModal()
    const offline = () => setUnavailable(true)
    if (embed) window.addEventListener('offline', offline)
    return () => {
      window.removeEventListener('offline', offline)
      dialog.close()
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus({ preventScroll: true })
    }
  }, [embed])

  function finish() {
    if (unavailable && !embed) onError?.()
    onClose()
  }

  function dismiss() {
    ref.current?.querySelector('video')?.pause()
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) finish()
    else setClosing(true)
  }

  return createPortal(<dialog ref={ref} aria-label={title} className="video-dialog" data-closing={closing}
    onCancel={event => { event.preventDefault(); dismiss() }}
    onClick={event => { event.stopPropagation(); if (event.target === event.currentTarget) dismiss() }}
    onKeyDown={event => event.stopPropagation()}
    onAnimationEnd={event => { if (closing && event.animationName === 'video-out') finish() }}>

      <button type="button" className="video-close" aria-label="Закрыть видео" onClick={dismiss}>×</button>
      <div className="video-screen" style={{ aspectRatio: aspect, width: 'min(94vw, ' + (80 * aspect) + 'dvh, 1280px)' }}>
        {!closing && (unavailable ? <p role="status">Видео сейчас недоступно. Попробуйте позже.</p>
          : embed ? <iframe src={embed} title={title} onError={() => setUnavailable(true)} allow="autoplay; fullscreen; picture-in-picture"
          referrerPolicy="strict-origin-when-cross-origin" allowFullScreen /> :
          <video src={src} autoPlay controls playsInline aria-label={title}
            onLoadedMetadata={({ currentTarget: v }) => { if (v.videoHeight) setAspect(v.videoWidth / v.videoHeight) }}
            onError={() => setUnavailable(true)} />)}
      </div>
  </dialog>, document.body)
}
