import { useCallback, useEffect, useState } from 'react'
import { adminRequest } from '../api'
import { list, reordered } from '../content'
import { getPrices, type Prices } from '../prices/model'
import type { Equipment } from '../../about'
import type { Specialist } from '../specialists/api'
import { errorText, type Data, type Row } from './model'

export function useServiceCatalogue() {
  const [data, setData] = useState<Data>()
  const [people, setPeople] = useState<Specialist[]>([])
  const [prices, setPrices] = useState<Prices>()
  const [equipment, setEquipment] = useState<Equipment[]>([])
  const [version, reload] = useState(0)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    void Promise.all([
      adminRequest('/v1/catalogue', { signal }).then((r) => r.json()),
      list<Specialist>('specialists', signal),
      getPrices(signal),
      list<Equipment>('equipment', signal),
    ])
      .then(([result, team, prices, equipment]) => {
        if (!signal.aborted) {
          setData(result)
          setPeople(team)
          setPrices(prices)
          setEquipment(equipment)
        }
      })
      .catch((e) => {
        if (!signal.aborted) setError(errorText(e))
      })
    return () => controller.abort()
  }, [version])

  const refresh = useCallback(() => {
    setError('')
    setData(undefined)
    reload((v) => v + 1)
  }, [])

  async function move(rows: Row[], i: number, j: number) {
    const updates = reordered(rows.map(row => ({ ...row, position: row.menuPosition ?? row.position })), i, j)
    setBusy(true)
    setError('')
    try {
      const response = await adminRequest('/v1/services/order', {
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

  return { data, people, error, busy, refresh, prices, equipment, move }
}
