import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { strict as assert } from 'node:assert'

const source = new URL('../design-tokens/tokens.json', import.meta.url)
const output = new URL('../src/shared/styles/tokens.css', import.meta.url)
const { categories, conflicts, counts } = JSON.parse(await readFile(source, 'utf8'))
assert(Array.isArray(conflicts) && !conflicts.length, 'Resolve Figma token conflicts first')
const schema = {
  colors: ['COLOR', 'Color/', 'color'],
  fontFamilies: ['STRING', 'Font/font-family/', 'font-figma'],
  fontStyles: ['STRING', 'Font/font-weight/', 'font-weight-figma'],
  fontSizes: ['FLOAT', 'Font/font-size/', 'text-figma'],
  lineHeights: ['FLOAT', 'Font/line-height/', 'leading-figma'],
  letterSpacing: ['FLOAT', 'Font/font-spacing/', 'tracking-figma'],
  spacing: ['FLOAT', 'Gap/', 'spacing-figma'],
  radii: ['FLOAT', 'Radius/', 'radius-figma'],
  opacity: ['FLOAT', '', 'figma'],
}
const weights = new Map([['Regular', 400], ['Medium', 500], ['SemiBold', 600]])
const names = new Map()
const ids = new Set()
const identifiers = new Set()
const theme = [], custom = [], utilities = [], unsupported = []

function slug(name) {
  assert(/^[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*$/.test(name), 'Invalid identifier: ' + name)
  return name.replaceAll('/', '-').toLowerCase()
}

function register(identifier) {
  assert(!identifiers.has(identifier), 'CSS name collision: ' + identifier)
  identifiers.add(identifier)
  return identifier
}

function format(group, name, token) {
  const { value } = token
  switch (group) {
    case 'colors':
      assert(/^#[\da-f]{6}([\da-f]{2})?$/i.test(value), name)
      return value
    case 'fontFamilies':
      assert(/^[\p{L}\d -]+$/u.test(value), name)
      return value.includes(' ') ? JSON.stringify(value) : value
    case 'fontStyles':
      assert(weights.has(value), 'Unknown weight: ' + value)
      return weights.get(value)
    default:
      assert(/^-?\d+(\.\d+)?$/.test(value) && Number.isFinite(Number(value)), name)
      assert(group === 'letterSpacing' || Number(value) >= 0, name)
      if (group === 'opacity') {
        assert(/^(Opacity|opacity)\/[\w-]+$/.test(name) && Number(value) <= 100, name)
        return value + '%'
      }
      return value + 'px'
  }
}

assert.deepEqual(Object.keys(categories).sort(), Object.keys(counts).sort())
for (const group of [...Object.keys(schema), 'typography', 'glass']) {
  assert(Object.hasOwn(categories, group), 'Missing category: ' + group)
}
for (const group of Object.keys(categories).sort()) {
  const entries = categories[group]
  assert(entries && typeof entries === 'object' && !Array.isArray(entries), group)
  assert.equal(Object.keys(entries).length, counts[group], group)
  for (const name of Object.keys(entries).sort()) {
    const token = entries[name]
    assert(token.id && !ids.has(token.id) && !names.has(name), 'Duplicate or missing ID/name: ' + name)
    ids.add(token.id)
    assert(typeof token.value === 'string' && token.value.length && token.type, name)
    names.set(name, { group, token })
    if (group === 'typography') continue
    if (!Object.hasOwn(schema, group)) {
      unsupported.push(name + ' — ' + token.value)
      continue
    }
    const [type, prefix, namespace] = schema[group]
    assert(token.type === type && name.startsWith(prefix) && token.collectionId && token.modeId, name)
    // These two collections use distinct names Opacity/full and opacity/full.
    const suffix = group === 'opacity' ? name.replace('/', '-') : slug(name.slice(prefix.length))
    const property = register('--' + namespace + '-' + suffix)
    names.get(name).property = property
    const target = group === 'opacity' ? custom : theme
    target.push('  ' + property + ': ' + format(group, name, token) + ';')
  }
}

for (const name of Object.keys(categories.typography).sort()) {
  const style = categories.typography[name]
  const match = /^Font\(family: "([^"]+)", style: ([^,]+), size: ([^,]+), weight: (\d+), lineHeight: ([^,]+), letterSpacing: ([^)]+)\)$/.exec(style.value)
  assert(style.type === 'TEXT' && match, 'Invalid text style: ' + name)
  const [, family, weight, size, numericWeight, line, tracking] = match
  assert(style.lineHeight.unit === 'PIXELS' && style.letterSpacing.unit === 'PIXELS', name)
  assert.equal(weights.get(style.fontName.style), Number(numericWeight), name)
  const declarations = [
    ['font-family', family, 'fontFamilies', style.fontName.family],
    ['font-weight', weight, 'fontStyles', style.fontName.style],
    ['font-size', size, 'fontSizes', style.fontSize],
    ['line-height', line, 'lineHeights', style.lineHeight.value],
    ['letter-spacing', tracking, 'letterSpacing', style.letterSpacing.value],
  ].map(([key, ref, group, expected]) => {
    const item = names.get(ref)
    assert(item?.group === group && item.token.value === String(expected), name + ': inconsistent ' + ref)
    return '  ' + key + ': var(' + item.property + ');'
  })
  const utility = register('type-' + slug(name))
  utilities.push('@utility ' + utility + ' {\n' + declarations.join('\n') + '\n}')
}

for (const entry of unsupported) console.warn('No CSS equivalent:', entry)
const css = [
  '/* Generated from design-tokens/tokens.json by npm run tokens:generate. */',
  '@theme static {\n' + theme.join('\n') + '\n}',
  ':root {\n' + custom.join('\n') + '\n}',
  ...utilities,
].join('\n\n') + '\n'
if (process.argv.includes('--check')) {
  assert(await readFile(output, 'utf8') === css, 'Stale tokens.css. Run npm run tokens:generate')
} else {
  await mkdir(new URL('.', output), { recursive: true })
  await writeFile(output, css)
}
console.log(names.size - unsupported.length, 'supported tokens,', unsupported.length, 'unsupported')
