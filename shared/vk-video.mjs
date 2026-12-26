// Store only a canonical public link, never supplied iframe markup or query parameters.
export function vkVideo(value) {
  if (typeof value !== 'string' || !/^https:\/\/(?:vk\.com|vkvideo\.ru)\//i.test(value)) return null
  let url
  try { url = new URL(value) } catch { return null }
  const ids = url.pathname === '/video_ext.php'
    ? url.searchParams.get('oid') + '_' + url.searchParams.get('id')
    : /^\/video(-?\d+_\d+)$/.exec(url.pathname)?.[1]
  return ids && /^-?[1-9]\d{0,14}_[1-9]\d{0,14}$/.test(ids) ? 'https://vkvideo.ru/video' + ids : null
}

export function vkEmbed(value) {
  const match = vkVideo(value)?.match(/video(-?\d+)_(\d+)$/)
  return match ? 'https://vkvideo.ru/video_ext.php?oid=' + match[1] + '&id=' + match[2] + '&autoplay=1' : null
}
