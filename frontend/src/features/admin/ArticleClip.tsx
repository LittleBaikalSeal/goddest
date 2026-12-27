import type { Section } from '../articles'
import { VideoEditor, type ClipOption } from './VideoEditor'

type Clip = Extract<Section['blocks'][number], { kind: 'video' }>

export function ArticleClip({ editor, value, change, setBusy, videos, remove }: {
  remove: () => void; editor: string; videos: ClipOption[]
  value: Clip; change: (next: Clip) => void; setBusy: (busy: boolean) => void
}) {
  return <VideoEditor remove={remove} editor={editor} library={videos} value={value} setBusy={setBusy}
    change={source => change({kind:'video', ...source})} />
}
