import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { createPortal } from 'react-dom'
import { specialistProfiles as people } from '../../src/features/specialists/profiles'
import { SpecialistStage, type Placement, type PortraitRole, type PortraitSettings } from '../../src/features/specialists/components/SpecialistStage'
import defaults from '../../src/features/specialists/portrait-settings.json'
import '../../src/index.css'
import './editor.css'

const draftKey = 'goddess-portrait-editor-v1'
const initial: Placement = { x: 0, y: 0, scale: 100 }
const controls = [
  { key: 'x', label: 'По горизонтали', min: -60, max: 60, step: 0.1 },
  { key: 'y', label: 'По вертикали', min: -60, max: 60, step: 0.1 },
  { key: 'scale', label: 'Масштаб', min: 20, max: 240, step: 1 },
] as const

function loadDraft(): PortraitSettings {
  try { return JSON.parse(localStorage.getItem(draftKey) || 'null') ?? defaults }
  catch { return defaults }
}

function Editor() {
  const [settings, setSettings] = useState(loadDraft)
  const [index, select] = useState(0)
  const [role, setRole] = useState<PortraitRole>('primary')
  const [viewport, setViewport] = useState(1440)
  const [doc, setDoc] = useState<Document | null>(null)
  const [ratio, setRatio] = useState(1)
  const [height, setHeight] = useState(810)
  const [status, setStatus] = useState('')
  const frame = useRef<HTMLIFrameElement>(null)
  const holder = useRef<HTMLDivElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const person = people[index]
  const current = role === 'secondary' ? (index + people.length - 1) % people.length : index
  const placement = settings[person.surname]?.[role] ?? initial
  // The iframe uses the same stylesheet and viewport media queries as the site.
  const [documentHtml] = useState(() => '<!doctype html><html lang="ru"><head>' +
    Array.from(document.querySelectorAll('style, link[rel="stylesheet"]'), node => node.outerHTML).join('') +
    '</head><body style="margin:0;overflow:hidden"></body></html>')

  useEffect(() => {
    try { localStorage.setItem(draftKey, JSON.stringify(settings)); setStatus('Черновик сохранён в этом браузере') }
    catch { setStatus('Сохраните файл настроек, чтобы продолжить позже') }
  }, [settings])

  useEffect(() => {
    const box = holder.current
    if (!box || !doc || !stage.current) return
    const resize = () => {
      setRatio(Math.min(1, box.clientWidth / viewport))
      setHeight(stage.current!.offsetHeight)
    }
    const observer = new ResizeObserver(resize)
    observer.observe(box)
    observer.observe(stage.current)
    resize()
    return () => observer.disconnect()
  }, [doc, viewport])

  function adjust(value: Placement) {
    setSettings(previous => ({ ...previous, [person.surname]: { ...previous[person.surname], [role]: value } }))
  }
  function download() {
    const blob = new Blob([JSON.stringify(settings, null, 2) + '\n'], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'portrait-settings.json'
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  return <div className="editor">
    <header><h1>Настройка портретов</h1><button className="save" onClick={download}>Скачать настройки</button></header>
    <div className="selectors">
      <label>Специалист<select value={index} onChange={e => select(Number(e.target.value))}>{people.map((p,i) => <option value={i} key={p.surname}>{p.surname} {p.given}</option>)}</select></label>
      <label>Положение в карточке<select value={role} onChange={e => setRole(e.target.value as PortraitRole)}><option value="primary">Главная · текущий портрет</option><option value="secondary">Главная · следующий портрет</option><option value="catalogue">Страница «Специалисты»</option></select></label>
      <label>Предпросмотр<select value={viewport} onChange={e => setViewport(Number(e.target.value))}><option value={1440}>Компьютер</option><option value={390}>Телефон</option></select></label>
    </div>
    <div className="sliders">{controls.map(c => <label key={c.key}>{c.label} <output>{placement[c.key]}%</output>
      <input type="range" min={c.min} max={c.max} step={c.step} value={placement[c.key]} onChange={e => adjust({ ...placement, [c.key]: Number(e.target.value) })}/>
    </label>)}<button onClick={() => adjust(initial)}>Сбросить положение</button></div>
    <div className="canvas" ref={holder} style={{height: height * ratio}}>
      <iframe ref={frame} title="Предпросмотр карточки" srcDoc={documentHtml} onLoad={() => setDoc(frame.current!.contentDocument)}
        style={{width:viewport,height,transform:`scale(${ratio})`}} />
    </div>
    {doc && createPortal(<div id={role === 'catalogue' ? undefined : 'specialists'} inert><SpecialistStage
      stage={stage} profile={people[current]} settings={settings}
      next={role === 'catalogue' ? undefined : people[(current + 1) % people.length]}
      side={role === 'catalogue' ? (index % 2 ? 'right' : 'left') : undefined}
    /></div>,doc.body)}
    <footer><span role="status">{status}</span><p>Когда закончите, скачайте настройки и прикрепите файл к чату, чтобы применить их на сайте.</p></footer>
  </div>
}

createRoot(document.getElementById('root')!).render(<Editor />)
