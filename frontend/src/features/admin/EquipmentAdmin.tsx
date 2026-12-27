import { HelpHeading } from './help/HelpHeading'
import { RecoveredVideos, VideoEditor, type ClipOption, type Source } from './VideoEditor'
import { useEffect, useState, type FormEvent } from 'react'
import { matchesSearch, searchTerms, searchText } from '../../../../shared/search.mjs'
import { LinkedContent, type LinkOption as Service } from './LinkedContent'
import type { Equipment } from '../about'
import { list, write } from './content'
import { useEditorBack, type Props } from './useEditorBack'

type Machine = Equipment & { revision: string; clips: Source[]; articleIds: string[] }

type Options = { services: Service[]; videos: ClipOption[]; articles: Service[] }

function EquipmentEditor({ item, services, articles, videos, registerBack, goHome }: Props & Options & { item: Machine }) {
  const [clips, setClips] = useState<Source[]>(item.clips)
  function update(next: Source[]) {
    setClips(next)
    setDirty(true)
  }
  const [busy, setBusy] = useState(false)
  const [dirty, setDirty] = useState(false)
  const [error, setError] = useState('')
  const back = useEditorBack({ registerBack, goHome }, dirty, busy)

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const tags = form.getAll('tag').map(value => String(value).trim()).filter(Boolean)
    if (new Set(tags).size !== tags.length) {
      setError('Характеристики не должны повторяться.')
      return
    }
    setBusy(true)
    setError('')
    try {
      await write('equipment', item, { tags, effect: form.get('effect'), serviceIds: form.getAll('services'),
        articleIds: form.getAll('articles'), clips: clips.map(c => ({...c,kind:'video'})) })
      goHome()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Не удалось сохранить.')
      setBusy(false)
    }
  }

  return <section className="admin-card admin-panel">
    <button className="work-button" disabled={busy} onClick={back}>← Назад</button>
    <HelpHeading><h1>{item.title}</h1></HelpHeading>
    <form onSubmit={save} onChange={() => setDirty(true)}>
      <fieldset disabled={busy} className="grid min-w-0 gap-3">
        {[0, 1, 2].map(index => <label key={index} className="work-field">
          Характеристика {index + 1}
          <input name="tag" defaultValue={item.tags[index]} maxLength={26} />
        </label>)}
        <label className="work-field">
          Эффект
          <textarea name="effect" defaultValue={item.effect} maxLength={280} />
        </label>
        <LinkedContent title="Связанные услуги" name="services" items={services} ids={item.services.map(s => s.id)} />
        <LinkedContent title="Статьи" name="articles" items={articles} ids={item.articleIds} />
        <h2>Видеоролики</h2>
        <RecoveredVideos editor={'equipment:'+item.id} setBusy={setBusy}
          occupied={([i],id) => !!clips[i] || clips.some(c => c.assetId === id)}
          append={(_,source) => update([...clips,source])} />
        {clips.map((clip,i) => <VideoEditor key={i} editor={'equipment:'+item.id+':'+i}
          value={clip} setBusy={setBusy} library={videos} change={source => update(clips.with(i,source))}
          remove={() => update(clips.filter((_,index) => index !== i))} />)}
        <button className="work-button" type="button" onClick={() => update([...clips,{}])}>Добавить видео</button>
        {error && <p role="alert">{error}</p>}
        <button className="work-button admin-action" disabled={!dirty}>Сохранить</button>
      </fieldset>
    </form>
  </section>
}

export default function EquipmentAdmin({ registerBack, goHome }: Props) {
  const [data, setData] = useState<Options & { items: Machine[] }>()
  const [attempt, retry] = useState(0)
  const [filter, setFilter] = useState('')
  const [item, edit] = useState<Machine>()
  const [error, setError] = useState('')
  function refresh() {
    edit(undefined)
    setError('')
    setData(undefined)
    retry(value => value + 1)
  }

  useEffect(() => {
    if (!item) return registerBack(goHome)
  }, [goHome, item, registerBack])

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    void Promise.all([list<Machine>('equipment', signal), list<Service>('services', signal),
      list<Service>('articles', signal), list<ClipOption>('equipment/videos', signal)])
      .then(([items, services, articles, videos]) => {
        if (!signal.aborted) setData({ items, services, articles, videos })
      })
      .catch(() => {
        if (!signal.aborted) setError('Не удалось загрузить аппараты и услуги.')
      })
    return () => controller.abort()
  }, [attempt])

  if (item && data) return <EquipmentEditor item={item} services={data.services} articles={data.articles} videos={data.videos} registerBack={registerBack} goHome={refresh} />
  return <section className="admin-card admin-panel">
    <button className="work-button" onClick={goHome}>← Назад</button>
    <HelpHeading><h1>Аппараты</h1></HelpHeading>
    <input type="search" className="work-button w-full" aria-label="Поиск аппарата"
      placeholder="Найти аппарат" value={filter} onChange={event => setFilter(event.target.value)} />
    {error ? <div role="alert">{error} <button className="work-button" onClick={refresh}>Повторить</button></div>
      : !data ? <p>Загружаем…</p>
        : data.items.filter(m => matchesSearch(searchText(m.title), searchTerms(filter))).map(machine => <button key={machine.id} className="work-button text-left" onClick={() => edit(machine)}>
          {machine.title}
        </button>)}
  </section>
}
