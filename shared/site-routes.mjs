// Public HTML entry points only. The Mini App is served from its own directory.
export const pagePaths = {
  services: '/services',
  works: '/works',
  specialists: '/specialists',
  prices: '/prices',
  promotions: '/promotions',
  about: '/about',
  reviews: '/reviews',
  contacts: '/contacts',
  articles: '/articles',
  jobs: '/jobs',
  loyalty: '/loyalty',
  legal: '/legal',
}

export const pagePattern = new RegExp('^(?:' + Object.values(pagePaths).join('|') + ')/?$')
export const detailPattern = /^\/(services|specialists|equipment|promotions|articles|jobs|loyalty)\/([a-z0-9]+(?:-[a-z0-9]+)*)\/?$/
