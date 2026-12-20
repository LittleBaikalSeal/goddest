import { Component, Suspense, type ReactNode } from 'react'

export class ChunkBoundary extends Component<{ children: ReactNode; className?: string }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    const { children, className } = this.props
    if (this.state.failed) {
      return <div className={className}>
        <p role="alert">Не удалось загрузить страницу. Проверьте соединение и попробуйте ещё раз.</p>
        <button type="button" className="button-feedback underline" onClick={() => window.location.reload()}>Повторить</button>
      </div>
    }
    return <Suspense fallback={<div className={className} role="status">Загружаем страницу…</div>}>
      {children}
    </Suspense>
  }
}
