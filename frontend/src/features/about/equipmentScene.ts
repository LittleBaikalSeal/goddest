const scenes = import.meta.glob<string>('./assets/equipment/*.webp', { eager: true, import: 'default' })

export function equipmentScene(slug: string, desktop: boolean) {
  const base = './assets/equipment/' + slug
  return (!desktop && scenes[base + '-mobile.webp']) || scenes[base + '.webp']
}
