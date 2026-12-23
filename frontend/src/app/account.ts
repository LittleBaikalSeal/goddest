import { isHttpUrl } from '../shared/api/validation'

const url = import.meta.env.VITE_ACCOUNT_URL
export const accountUrl = isHttpUrl(url) && url.startsWith('https://') ? url : undefined
