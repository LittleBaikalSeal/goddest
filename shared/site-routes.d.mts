type Page = 'services' | 'works' | 'specialists' | 'prices' | 'promotions' | 'about'
  | 'reviews' | 'contacts' | 'articles' | 'jobs' | 'loyalty' | 'legal'

export const pagePaths: { readonly [K in Page]: `/${K}` }
export const pagePattern: RegExp
export const detailPattern: RegExp
