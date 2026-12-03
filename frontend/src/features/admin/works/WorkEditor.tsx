import { useEffect, useRef, useState } from 'react'
import { defaultTransform } from '../../../../../shared/work-frame.mjs'
import { categories, consultations } from '../../services/data'
import { sideTitle, uploadPhoto, useWorkMedia, type Draft, type Side } from './api'
import { PhotoEditor } from './PhotoEditor'

export function WorkEditor({ draft, patch, busy, onUpload, onSave, onPreview }: {
  draft: Draft
  patch: (change: (previous: Draft) => Draft) => void
  busy: boolean
  onUpload: (loading: boolean) => void
  onSave: () => void
  onPreview: (publish: boolean) => void
}) {
  const [uploading, setUploading] = useState<Side>()
  const [uploadError, setUploadError] = useState<string>()
  const uploadRequest = useRef<AbortController>(null)
  const before = useWorkMedia(draft.id, draft.before?.asset.id, 'preview')
  const after = useWorkMedia(draft.id, draft.after?.asset.id, 'preview')
  const photoError = before?.error || after?.error
  const editing = !busy && !uploading
  const canPreview = Boolean(draft.before && draft.after && before?.src && after?.src)
  const options = draft.category && !categories.includes(draft.category) ? [draft.category, ...categories] : categories

  useEffect(() => () => uploadRequest.current?.abort(), [])

  async function upload(side: Side, file: File | undefined) {
    if (!file || uploadRequest.current) return
    const controller = new AbortController()
    uploadRequest.current = controller
    setUploadError(undefined)
    setUploading(side)
    onUpload(true)
    try {
      const asset = await uploadPhoto(draft.id, file, controller.signal)
      if (controller.signal.aborted) return
      patch((previous) => ({ ...previous, [side]: { asset, transform: defaultTransform } }))
    } catch (error) {
      if (!controller.signal.aborted) setUploadError(error instanceof Error ? error.message : 'Не удалось загрузить фото.')
    } finally {
      uploadRequest.current = null
      if (!controller.signal.aborted) {
        setUploading(undefined)
        onUpload(false)
      }
    }
  }

  return (
    <form className="space-y-6" onSubmit={(event) => {
      event.preventDefault()
      if (canPreview && editing) onSave()
    }}>
      <fieldset disabled={busy} className="grid gap-3 sm:grid-cols-2">
        {(['before', 'after'] as const).map((side) => {
          const image = side === 'before' ? before : after
          return (
            <label key={side} className="work-input grid content-start gap-2 text-sm">
              <strong>Фото «{sideTitle[side]}»</strong>
              <small className="admin-muted" id={`work-${side}-hint`}>
                {side === 'before' ? 'Снимок до процедуры.' : 'Снимок результата после процедуры.'} JPG, PNG или WebP до 15 МБ.
              </small>
              {image?.src && <img src={image.src} alt="" className="h-20 w-full object-contain" />}
              <input
                aria-describedby={`work-${side}-hint`}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                disabled={!editing}
                className="work-file w-full text-xs"
                onChange={(event) => {
                  const input = event.currentTarget
                  void upload(side, input.files?.[0])
                  input.value = ''
                }}
              />
            </label>
          )
        })}
        {uploading && <p role="status" className="text-sm">Загружаем фото «{sideTitle[uploading]}»…</p>}
        {uploadError && <p role="alert" className="work-error text-sm">{uploadError}</p>}
      </fieldset>

      {photoError && <p className="work-error text-sm" role="alert">{photoError} Загрузите файл ещё раз.</p>}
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

      <fieldset disabled={!editing} className="grid gap-4 sm:grid-cols-2">
        <label className="work-field">
          Название
          <small className="admin-muted" id="work-title-hint">Короткое название для списка в админке. Обязательно и для черновика.</small>
          <input aria-describedby="work-title-hint" required maxLength={120} value={draft.title} onChange={(event) => {
            const title = event.currentTarget.value
            patch((previous) => ({ ...previous, title }))
          }} />
        </label>
        <label className="work-field">
          Услуга
          <small className="admin-muted" id="work-service-hint">Выберите услугу из подсказок или введите свою. Это название увидят на карточке. Обязательно для публикации.</small>
          <input aria-describedby="work-service-hint" list="work-services" maxLength={160} value={draft.service} onChange={(event) => {
            const service = event.currentTarget.value
            patch((previous) => ({ ...previous, service }))
          }} />
          <datalist id="work-services">
            {[...new Set(consultations.map((service) => service.title))].map((title) => <option key={title} value={title} />)}
          </datalist>
        </label>
        <label className="work-field">
          Категория
          <small className="admin-muted" id="work-category-hint">Выберите раздел, в котором работа появится на сайте. Обязательно для публикации.</small>
          <select aria-describedby="work-category-hint" value={draft.category} onChange={(event) => {
            const category = event.currentTarget.value
            patch((previous) => ({ ...previous, category }))
          }}>
            <option value="">Выберите категорию</option>
            {options.map((category) => <option key={category}>{category}</option>)}
          </select>
        </label>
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

      <div className="flex flex-wrap gap-2">
        <button type="submit" className="work-button admin-action" disabled={!canPreview || !editing}>
          {draft.status === 'published' ? 'Проверить изменения' : 'Сохранить черновик'}
        </button>
        <button type="button" className="work-button" disabled={!canPreview || !editing} onClick={() => onPreview(false)}>
          Предпросмотр
        </button>
        {draft.status === 'draft' && (
          <button type="button" className="work-button" disabled={!canPreview || !editing} onClick={() => onPreview(true)}>
            Опубликовать
          </button>
        )}
      </div>
    </form>
  )
}
