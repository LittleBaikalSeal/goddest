import { formatOldPrice, formatPrice, type PriceItem } from '../../prices'
import { Arrows } from '../ContentControls'
import { optionDraft, priceKinds, quote, type OptionDraft } from './model'

type Kind = PriceItem['priceKind']

export function PriceOptions({ kind, drafts, setKind, change }: {
  kind: Kind; drafts: OptionDraft[]
  setKind: (next: Kind) => void; change: (rows: OptionDraft[]) => void
}) {
  const multiple = kind === 'alternatives'
  const rows = multiple ? drafts : drafts.slice(0, 1)
  return <>
    <label className="work-field">
      Тип стоимости
      <select name="priceKind" value={kind} onChange={event => {
        const value = event.target.value as Kind
        if (value === 'alternatives' && drafts.length < 2) change([...drafts, optionDraft()])
        setKind(value)
      }}>
        {Object.entries(priceKinds).map(([key, title]) => <option key={key} value={key}>{title}</option>)}
      </select>
    </label>
    {kind !== 'unspecified' && rows.map((row, i) => {
      const field = (key: keyof OptionDraft) => ({
        name: key, value: row[key],
        onChange: (event: React.ChangeEvent<HTMLInputElement>) => change(drafts.with(i, { ...row, [key]: event.target.value })),
      })
      return <div key={i} className="admin-item grid gap-2">
        {multiple && <div className="flex flex-wrap items-center justify-between gap-2">
          Вариант {i + 1}
          <Arrows label={'Вариант ' + (i + 1)} count={rows.length} index={i}
            move={target => change(rows.with(i, rows[target]).with(target, row))} />
        </div>}
        <label className="work-field">Подпись варианта<input maxLength={200} {...field('label')} /></label>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <label className="work-field">{kind === 'range' ? 'Минимум' : 'Цена'}, ₽
            <input inputMode="decimal" required {...field('amount')} />
          </label>
          {kind === 'range' ?
            <label className="work-field">Максимум, ₽<input inputMode="decimal" required {...field('amountMax')} /></label> :
            <label className="work-field">Старая цена, ₽<input inputMode="decimal" {...field('oldAmount')} /></label>}
        </div>
        {multiple && rows.length > 2 && <button type="button" className="work-button"
          onClick={() => change(rows.filter((_, n) => n !== i))}>Убрать вариант {i + 1}</button>}
      </div>
    })}
    {multiple && rows.length < 100 && <button type="button" className="work-button"
      onClick={() => change([...rows, optionDraft()])}>Добавить вариант</button>}
  </>
}

export function ItemPreview({ title, medicalCode, isNew, kind, drafts }: {
  title: string; medicalCode: string; isNew: boolean; kind: Kind; drafts: OptionDraft[]
}) {
  const offer = quote(kind, drafts)
  return <section className="admin-item grid gap-2">
    <h2 className="admin-muted text-sm">Предпросмотр</h2>
    <strong>{title || 'Название позиции'}</strong>
    {(isNew || medicalCode) && <small>{[isNew && 'Новинка', medicalCode].filter(Boolean).join(' · ')}</small>}
    {offer ? <p>{formatPrice(offer) || 'Без цены'} <del className="admin-muted inline-block max-w-full">{formatOldPrice(offer)}</del></p>
      : <small>Проверьте суммы вариантов.</small>}
  </section>
}
