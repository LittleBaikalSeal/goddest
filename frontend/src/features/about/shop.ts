import { isHttpUrl } from '../../shared/api/validation'

const shopUrl = import.meta.env.VITE_SHOP_URL
export const fallbackShop = isHttpUrl(shopUrl) && shopUrl.startsWith('https://') ? shopUrl : undefined
