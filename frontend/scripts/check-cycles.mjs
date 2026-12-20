import ts from 'typescript'

const root = ts.sys.resolvePath('src')
const modules = new Set(ts.sys.readDirectory(root, ['.ts', '.tsx']))
const options = { moduleResolution: ts.ModuleResolutionKind.Bundler, jsx: ts.JsxEmit.ReactJSX }
const visited = new Set()
const stack = new Set()

function visit(file) {
  if (stack.has(file)) {
    const chain = [...stack, file]
    const cycle = chain.slice(chain.indexOf(file)).map(path => path.slice(root.length + 1))
    console.error('Циклический импорт: ' + cycle.join(' → '))
    process.exitCode = 1
    return
  }
  if (visited.has(file)) return
  visited.add(file)
  stack.add(file)
  const source = ts.createSourceFile(file, ts.sys.readFile(file), ts.ScriptTarget.Latest)
  function inspect(node) {
    let specifier = node.moduleSpecifier
    if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) specifier = node.arguments[0]
    if (ts.isImportTypeNode(node)) specifier = node.argument.literal
    if (specifier && ts.isStringLiteralLike(specifier)) {
      const path = specifier.text
      if (path.startsWith('.') || path.startsWith('/src/')) {
        const name = path.startsWith('/src/') ? root + path.slice(4) : path
        const target = ts.resolveModuleName(name, file, options, ts.sys).resolvedModule?.resolvedFileName
        if (modules.has(target)) visit(target)
      }
    }
    ts.forEachChild(node, inspect)
  }
  inspect(source)
  stack.delete(file)
}

for (const file of modules) visit(file)
