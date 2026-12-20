import { useMediaUpload } from '../useMediaUpload'
import { MediaField, UploadProgress } from '../MediaControls'
import { useEffect, useState } from 'react'
import { defaultTransform } from '../../../../../shared/work-frame.mjs'
import type { Catalogue } from '../../services'
import { adminRequest } from '../api'
import { sideTitle, useWorkMedia, type Draft, type Side } from './api'
import { PhotoEditor } from './PhotoEditor'

export function WorkEditor({ draft, patch, dirty, busy, onUpload, onSave, onPreview }: {
  draft: Draft
  patch: (change: (previous: Draft) => Draft) => void
  dirty: boolean
  busy: boolean
  onUpload: (loading: boolean) => void
  onSave: () => void
  onPreview: (publish: boolean) => void
}) {
  const media = useMediaUpload()
  const [uploadError, setUploadError] = useState<string>()
  const before = useWorkMedia(draft.before?.asset.id, 'work-preview')
  const after = useWorkMedia(draft.after?.asset.id, 'work-preview')
  const photoError = before?.error || after?.error
  const editing = !busy && !media.progress
  const canPreview = Boolean(draft.before && draft.after && before?.src && after?.src)
  const [catalogue, setCatalogue] = useState<Catalogue>()
  const [catalogueError, setCatalogueError] = useState(false)
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    adminRequest('/v1/catalogue', { signal }).then(response => response.json())
      .then(data => { if (!signal.aborted) setCatalogue(data) })
      .catch(() => { if (!signal.aborted) setCatalogueError(true) })
    return () => controller.abort()
  }, [])

  async function upload(side: Side, file: File) {
    setUploadError(undefined)
    onUpload(true)
    try {
      const { assetId, preview } = await media.upload(file, 'work')
      if (!preview) throw new Error('Не удалось получить размеры фотографии.')
      const asset = { id: assetId, ...preview }
      patch(previous => ({ ...previous, [side]: { asset, transform: defaultTransform } }))
    } catch (error) {
      setUploadError(error instanceof Error ? error.message : 'Не удалось загрузить фото.')
    } finally {
      onUpload(false)
    }
  }

  return (
    <form className="grid min-w-0 gap-3" onSubmit={(event) => {
      event.preventDefault()
      if (dirty && editing && (draft.status !== 'published' || canPreview)) onSave()
    }}>
      <fieldset disabled={busy} className="grid gap-3 sm:grid-cols-2">
        {(['before', 'after'] as const).map((side) => {
          const image = side === 'before' ? before : after
          return (
            <div key={side} className="grid min-w-0 content-start gap-2 text-sm">
              <MediaField customEditor label={'Фото «' + sideTitle[side] + '»'} disabled={!editing}
                onFiles={([file]) => void upload(side, file)} />
              {image?.src && <img src={image.src} alt="" className="h-20 w-full object-contain" />}
              {draft[side] && draft.status !== 'published' && (
                <button type="button" className="work-button" disabled={!editing}
                  onClick={() => patch(previous => ({ ...previous, [side]: null }))}>
                  Убрать фото «{sideTitle[side]}»
                </button>
              )}
            </div>
          )
        })}
        {media.progress && <UploadProgress {...media.progress} cancel={media.cancel} />}
        {uploadError && <p role="alert">{uploadError}</p>}
      </fieldset>

      {photoError && <p role="alert">{photoError} Загрузите файл ещё раз.</p>}
      {draft.before && draft.after && !canPreview && !photoError && <p role="status">Открываем редактор…</p>}
      {draft.before && draft.after && before?.src && after?.src && (
        <PhotoEditor photos={{
          before: { ...draft.before.asset, transform: draft.before.transform, src: before.src },
          after: { ...draft.after.asset, transform: draft.after.transform, src: after.src },
        }} onChange={(side, transform) => {
          if (!editing) return
          patch((previous) => {
            const photo = previous[side]
            return photo ? { ...previous, [side]: { ...photo, transform: transform(photo.transform) } } : previous
          })
        }} />
      )}

      <fieldset disabled={!editing} className="grid gap-3 sm:grid-cols-2">
        <label className="work-field">
          Название
          <small className="admin-muted" id="work-title-hint">Короткое название для списка в админке. Обязательно и для черновика.</small>
          <input aria-describedby="work-title-hint" required maxLength={120} value={draft.title} onChange={(event) => {
            const title = event.currentTarget.value
            patch((previous) => ({ ...previous, title }))
          }} />
        </label>
        <label className="work-field">
          Категория
          <small className="admin-muted">Раздел галереи на сайте. Обязательно для публикации.</small>
          <select value={draft.categoryId ?? ''} disabled={!catalogue} onChange={(event) => {
            const categoryId = event.currentTarget.value || null
            patch(previous => ({ ...previous, categoryId }))
          }}>
            <option value="">Выберите категорию</option>
            {catalogue?.['service-categories'].map(c => <option key={c.id} value={c.id}>{c.title}</option>)}
          </select>
        </label>
        {catalogueError && <p role="alert">Не удалось загрузить каталог. Откройте редактор заново.</p>}
        <details className="admin-fold sm:col-span-2">
          <summary className="cursor-pointer">Услуги · выбрано {draft.serviceIds.length}</summary>
          <p className="admin-muted my-2 text-xs">Выберите услуги, на страницах которых должна появиться работа.</p>
          {catalogue?.services.map(item => (
            <label key={item.id} className="flex min-h-11 items-center gap-2 text-sm">
              <input type="checkbox" checked={draft.serviceIds.includes(item.id)} onChange={event => {
                const checked = event.currentTarget.checked
                patch(previous => {
                  const ids = checked ? [...previous.serviceIds, item.id] : previous.serviceIds.filter(id => id !== item.id)
                  const service = ids.map(id => catalogue.services.find(s => s.id === id)?.title).join(', ')
                  return { ...previous, serviceIds: ids, service }
                })
              }} />
              {item.title}
            </label>
          ))}
        </details>
        <label className="work-field">
          Порядок показа
          <small className="admin-muted" id="work-position-hint">Целое число от 0 до 99999. Меньшие числа идут первыми, при равенстве — сначала более новые работы.</small>
          <input aria-describedby="work-position-hint" type="number" min={0} max={99999} step={1} value={draft.position} onChange={(event) => {
            const position = event.currentTarget.valueAsNumber || 0
            patch((previous) => ({ ...previous, position }))
          }} />
        </label>
        <label className="work-field sm:col-span-2">
          Описание
          <small className="admin-muted" id="work-description-hint">Необязательно. Можно записать, что изменилось после процедуры.</small>
          <textarea aria-describedby="work-description-hint" maxLength={2000} rows={3} value={draft.description} onChange={(event) => {
            const description = event.currentTarget.value
            patch((previous) => ({ ...previous, description }))
          }} />
        </label>
        <p className="admin-muted text-xs sm:col-span-2">Исходные файлы доступны только администраторам.</p>
      </fieldset>

      <div className="admin-actions">
        <button type="submit" className="work-button admin-action" disabled={!dirty || !editing || (draft.status === 'published' && !canPreview)}>
          {draft.status === 'published' ? 'Проверить изменения' : draft.status === 'hidden' ? 'Сохранить' : 'Сохранить черновик'}
        </button>
        <button type="button" className="work-button" disabled={!canPreview || !editing} onClick={() => onPreview(false)}>
          Предпросмотр
        </button>
        {draft.status !== 'published' && (
          <button type="button" className="work-button" disabled={!canPreview || !editing} onClick={() => onPreview(true)}>
            Опубликовать
          </button>
        )}
      </div>
    </form>
  )
}
