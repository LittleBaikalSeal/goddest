import { useCallback, useEffect, useState } from 'react'
import { adminRequest } from '../api'
import { list, reordered } from '../content'
import type { Specialist } from '../specialists/api'
import { errorText, type Data, type Row, type ServiceRow, type Tab } from './model'

export function useServiceCatalogue() {
  const [data, setData] = useState<Data>()
  const [people, setPeople] = useState<Specialist[]>([])
  const [version, reload] = useState(0)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    void Promise.all([
      adminRequest('/v1/catalogue', { signal }).then((r) => r.json()),
      list<Specialist>('specialists', signal),
    ])
      .then(([result, team]) => {
        if (!signal.aborted) {
          setData(result)
          setPeople(team)
        }
      })
      .catch((e) => {
        if (!signal.aborted) setError(errorText(e))
      })
    return () => controller.abort()
  }, [version])

  const refresh = useCallback(() => {
    setError('')
    reload((v) => v + 1)
  }, [])

  function updatePrice(updated: ServiceRow) {
    setData(current => current && {
      ...current,
      services: current.services.map(item => item.id === updated.id ? updated : item),
    })
  }

  async function move(tab: Tab, rows: Row[], i: number, j: number) {
    const updates = reordered(rows, i, j)
    setBusy(true)
    setError('')
    try {
      const response = await adminRequest('/v1/' + tab + '/order', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rows: updates }),
      })
      setData(await response.json())
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(false)
    }
  }

  return { data, people, error, busy, refresh, updatePrice, move }
}
