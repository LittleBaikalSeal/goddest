export function PhotoViewport({ desktop, setDesktop }: { desktop: boolean; setDesktop: (desktop: boolean) => void }) {
  return <>
    <div role="group" aria-label="Вид предпросмотра" className="grid grid-cols-2 gap-2">
      <button type="button" className="work-button" aria-pressed={desktop} onClick={() => setDesktop(true)}>Компьютер</button>
      <button type="button" className="work-button" aria-pressed={!desktop} onClick={() => setDesktop(false)}>Телефон</button>
    </div>
    <p className="admin-muted text-sm">Перетащите фото или измените масштаб двумя пальцами. Положение и масштаб общие для обоих экранов.</p>
  </>
}

export function PhotoScale({ scale, change, reset, changed }: {
  scale: number; change: (scale: number) => void; reset: () => void; changed: boolean
}) {
  return <>
    <label className="grid gap-1 text-sm">Масштаб
      <input className="h-11 w-full accent-[var(--admin-focus)]" type="range" min="50" max="200" value={scale}
        onChange={e => change(Number(e.target.value))} />
    </label>
    <button className="work-button" type="button" disabled={!changed} onClick={reset}>Сбросить к автоматическому</button>
  </>
}
