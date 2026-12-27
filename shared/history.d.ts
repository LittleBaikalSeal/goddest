export type ChangeDetail = { label: string; before: string; after: string } | { label: string; note: string }
export type HistoryEntry = {
  key: string
  day: string
  time: string
  employee: string
  section: string
  description: string
  title: string | null
  details: ChangeDetail[]
}
export type HistoryOption = { value: string; label: string }
export type HistoryPage = {
  items: HistoryEntry[]
  next: string | null
  filters?: { employee: HistoryOption[]; section: HistoryOption[]; action: HistoryOption[] }
}
