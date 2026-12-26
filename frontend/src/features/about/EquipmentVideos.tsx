import { useState } from 'react'
import { useDesktop } from '../../shared/hooks/useDesktop'
import { SectionMarquee } from '../../shared/ui/SectionMarquee'
import { Pagination } from '../../shared/ui/Pagination'
import { VideoPreview } from '../../shared/ui/VideoPreview'
import { BlurLayers } from '../../shared/ui/BlurLayers'
import { Published } from '../articles/showcase'
import { equipmentScene } from './equipmentScene'
import type { Equipment } from './equipment'
import './EquipmentVideos.css'

export function EquipmentVideos({ videos, slug }: { slug: string; videos: NonNullable<Equipment['videos']> }) {
  const [page, setPage] = useState(1)
  const desktop = useDesktop()
  const size = desktop ? 3 : 1
  const count = Math.ceil(videos.length / size)
  const current = Math.min(page,count)
  if (!count) return null
  return <section className="equipment-videos" aria-label="Видео об аппарате">
    <SectionMarquee centered title="Видео" subtitle="Аппарат" />
    <div className="equipment-clips">
      {videos.slice((current - 1) * size, current * size).map(video =>
        <VideoPreview key={video.id} src={video.url} title={video.title} cover={video.cover ?? equipmentScene(slug,desktop)} className="equipment-clip">
          {video.published && <Published date={video.published} />}
          <span className="equipment-clip-fade" aria-hidden="true"><BlurLayers smooth /></span>
          <span className="equipment-clip-copy">
            <strong>{video.title}</strong>
            {video.description && <span>{video.description}</span>}
          </span>
        </VideoPreview>)}
    </div>
    {count > 1 && <Pagination label="Страницы видео" page={current} pageCount={count} onChange={setPage} />}
  </section>
}
