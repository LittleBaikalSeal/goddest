import { dirname, relative, resolve, sep } from 'node:path'

const root = resolve(import.meta.dirname, '../src')
const publicEntries = new Set(['index', 'site', 'showcase', 'consultations', 'bonus'])

export default {
  meta: {
    type: 'problem',
    messages: {
      layer: 'Слой {{from}} не может импортировать {{to}}.',
      internal: 'Используйте публичную точку входа features/{{feature}}.',
    },
  },
  create(context) {
    const [layer, feature] = relative(root, context.filename).split(sep)

    function check(node) {
      const source = node.source
      const path = source?.type === 'TemplateLiteral' && !source.expressions.length
        ? source.quasis[0].value.cooked
        : source?.value
      if (typeof path !== 'string' || !(path.startsWith('.') || path.startsWith('/src/'))) return
      const file = path.startsWith('/src/') ? resolve(root, path.slice(5)) : resolve(dirname(context.filename), path)
      const [target, name, ...parts] = relative(root, file).split(sep)
      const toApp = target === 'app' || target === 'main.tsx' || target === 'main'
      if ((layer === 'shared' && target === 'features') || (toApp && (layer === 'shared' || layer === 'features'))) {
        context.report({ node: source, messageId: 'layer', data: { from: layer, to: target } })
        return
      }
      if (target !== 'features' || !name || (layer === 'features' && feature === name)) return
      if (parts.length && !publicEntries.has(parts.join('/').replace(/\.tsx?$/, ''))) {
        context.report({ node: source, messageId: 'internal', data: { feature: name } })
      }
    }

    return {
      ImportDeclaration: check,
      ExportNamedDeclaration: check,
      ExportAllDeclaration: check,
      ImportExpression: check,
      TSImportType: check,
    }
  },
}
