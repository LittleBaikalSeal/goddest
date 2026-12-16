import { resolveRoute } from './routes'
import { InteriorPage } from './layout/InteriorPage'
import { HomePage } from './pages'

export default function App() {
  const page = resolveRoute(window.location.pathname)
  return page ? <InteriorPage {...page} /> : <HomePage />
}
