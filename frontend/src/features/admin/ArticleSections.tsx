import { useEffect, useState } from 'react'
import { list } from './content'
import { ArticleImage } from './ArticleImage'
import { ArticleClip } from './ArticleClip'
import { RecoveredVideos, type ClipOption } from './VideoEditor'
import { useConfirmation } from './useConfirmation'
import type { Section } from '../articles'

type Block = Section['blocks'][number]
type Table = Extract<Block, {kind: 'table'}>

function TableFields({ table, change }: { table: Table; change: (value: Table) => void }) {
  const confirm = useConfirmation()
  const { columns, rows } = table
  function removeColumn(i: number) {
    const omit = (row: string[]) => row.filter((_, j) => i !== j)
    change({ ...table, columns: omit(columns), rows: rows.map(omit) })
  }
  return <>
    <div className="work-field min-w-0 overflow-x-auto">
      <table className="border-separate border-spacing-1">
        <thead><tr>{columns.map((name, i) => <th key={i} className="min-w-32">
          <input required maxLength={500} placeholder={'Столбец ' + (i+1)} aria-label={'Название столбца ' + (i+1)}
            value={name} onChange={e => change({...table, columns:columns.with(i,e.target.value)})} />
          {columns.length > 1 && <button type="button" className="work-button font-normal work-danger"
            onClick={() => confirm({ title: 'Удалить столбец вместе с данными?', accept: () => removeColumn(i) })}>Убрать столбец</button>}
        </th>)}</tr></thead>
        <tbody>{rows.map((row, i) => <tr key={i}>
          {row.map((cell,j) => <td key={j}>
            <input maxLength={5000} value={cell} aria-label={'Строка '+(i+1)+', столбец '+(j+1)}
              onChange={e => change({...table, rows:rows.with(i,row.with(j,e.target.value))})} />
          </td>)}
          {rows.length > 1 && <td><button className="work-button work-danger" type="button" aria-label={'Удалить строку '+(i+1)}
            onClick={() => { confirm({ title: 'Удалить строку?', accept: () => change({...table,rows:rows.filter((_,n) => n !== i)}) }) }}>×</button></td>}
        </tr>)}</tbody>
      </table>
    </div>
    <div className="flex flex-wrap gap-2">
      <button type="button" className="work-button" disabled={rows.length >= 100}
        onClick={() => change({...table,rows:[...rows,columns.map(() => '')]})}>+ Строка</button>
      <button type="button" className="work-button" disabled={columns.length >= 20}
        onClick={() => change({...table,columns:[...columns,''],rows:rows.map(row => [...row,''])})}>+ Столбец</button>
    </div>
  </>
}

export function ArticleSections({ value, change, setBusy, revision, owner }: { owner: string; revision?: string; setBusy: (busy: boolean) => void; value: Section[]; change: (sections: Section[]) => void }) {
  const confirm = useConfirmation()
  const enabled = value.some(section => section.blocks.some(b => b.kind === 'video'))
  const [library,setLibrary] = useState<{ videos: ClipOption[]; error?: string }>({ videos: [] })
  useEffect(() => {
    if (!enabled) return
    const controller = new AbortController()
    list<ClipOption>('equipment/videos',controller.signal).then(items => {
      if (!controller.signal.aborted) setLibrary({videos:items})
    }).catch(() => { if (!controller.signal.aborted) setLibrary({videos:[],error:'Не удалось загрузить список видео.'}) })
    return () => controller.abort()
  }, [enabled, revision])

  return <>
    {enabled && library.error && <p role="alert">{library.error}</p>}
    <h2 className="text-lg font-medium">Содержание</h2>
    <RecoveredVideos editor={'block:'+owner} setBusy={setBusy}
      occupied={([i,j],id) => value[i]?.blocks[j]?.kind === 'video' ||
        value.some(s => s.blocks.some(b => b.kind === 'video' && b.assetId === id))}
      append={([i],source) => {
        const index = Math.min(i,value.length-1)
        const section = value[index]
        change(value.with(index,{...section,blocks:[...section.blocks,{kind:'video',...source}]}))
      }} />
    <p className="admin-muted text-sm">Ссылки на разделы появятся автоматически по их заголовкам.</p>
    {value.map(({title,blocks}, i) => {
      const update = (items: Block[]) => change(value.with(i,{title,blocks:items}))
      return <div key={i} className="grid min-w-0 gap-3 border-t border-[var(--admin-border)] pt-3">
        <label className="work-field">Заголовок раздела {i+1}
          <input required maxLength={500} value={title} onChange={e => change(value.with(i,{title:e.target.value,blocks}))} />
        </label>
        {blocks.map((b,j) => {
          const replace = (next: Block) => update(blocks.with(j,next))
          const remove = () => confirm({ title: 'Удалить этот фрагмент?', accept: () =>
            update(blocks.length === 1 ? [{kind:'text',text:''}] : blocks.filter((_,n) => n !== j)) })
          return <div className="grid min-w-0 gap-2" key={j}>
            {b.kind === 'video' ? <ArticleClip remove={remove} editor={'block:'+owner+':'+i+':'+j} videos={library.videos} value={b} change={replace} setBusy={setBusy} />
              : b.kind === 'image' ? <ArticleImage value={b} change={replace} setBusy={setBusy} />
              : b.kind === 'table' ? <TableFields table={b} change={replace} /> : <>
              {b.kind === 'note' && <label className="work-field">Заголовок заметки
                <input required maxLength={500} value={b.heading} onChange={e => replace({...b,heading:e.target.value})} />
              </label>}
              <label className="work-field">{b.kind === 'note' ? 'Выделенная заметка' : 'Текст'}
                <textarea required rows={4} maxLength={50000} value={b.text} onChange={e => replace({...b,text:e.target.value})} />
              </label>
            </>}
            {(blocks.length > 1 || b.kind === 'video' || b.kind === 'image') && <div className="flex flex-wrap gap-2">
              {[-1,1].map(step => <button key={step} type="button" className="work-button"
                disabled={!blocks[j+step]} onClick={() => update(blocks.with(j,blocks[j+step]).with(j+step,b))}>
                {step < 0 ? 'Выше' : 'Ниже'}
              </button>)}
            {b.kind !== 'video' && <button type="button" className="work-button work-danger justify-self-end" onClick={remove}>
              Удалить {b.kind === 'image' ? 'изображение' : b.kind === 'note' ? 'заметку' : b.kind === 'table' ? 'таблицу' : 'текст'}
            </button>}</div>}
          </div>
        })}
        <div className="flex flex-wrap gap-2">
          <button type="button" className="work-button" onClick={() => update([...blocks,{kind:'text',text:''}])}>+ Текст</button>
          <button type="button" className="work-button" onClick={() => update([...blocks,{kind:'note',heading:'',text:''}])}>+ Заметка</button>
          <button type="button" className="work-button" onClick={() => update([...blocks,{kind:'image',imageId:'',alt:''}])}>+ Изображение</button>
          <button type="button" className="work-button" onClick={() => update([...blocks,{kind:'video',vk:''}])}>+ Видео</button>
          <button type="button" className="work-button" onClick={() => update([...blocks,{kind:'table',columns:['',''],rows:[['','']]}])}>+ Таблица</button>
        </div>
        {value.length > 1 && <button type="button" className="work-button work-danger" onClick={() => {
          confirm({ title: 'Удалить раздел вместе с его содержимым?', accept: () => change(value.filter((_,n) => n !== i)) })
        }}>Удалить раздел {i+1}</button>}
      </div>
    })}
  </>
}
