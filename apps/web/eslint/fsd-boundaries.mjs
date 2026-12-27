import path from "node:path"

const ROOT = path.resolve(import.meta.dirname, "..")
const LAYERS = ["app", "screens", "widgets", "features", "entities", "shared"]
// The root app/ of Next.js is above every layer
const ORDER = ["routes", ...LAYERS]
const WITH_SLICES = ["screens", "widgets", "features", "entities"]

// "src/features/auth/ui/x.tsx" → { layer: "features", slice: "auth", rest: ["ui", "x.tsx"] }
function locate(file) {
  const [src, layer, ...parts] = path.relative(ROOT, file).split(path.sep)
  if (src === "app") return { layer: "routes", slice: null, rest: [] }
  if (src !== "src" || !LAYERS.includes(layer)) return null
  if (!WITH_SLICES.includes(layer)) return { layer, slice: null, rest: parts }
  return { layer, slice: parts[0], rest: parts.slice(1) }
}

// An alias and a relative path become the same file path
function resolveImport(source, fromFile) {
  if (source.startsWith("."))
    return path.resolve(path.dirname(fromFile), source)
  if (source.startsWith("@/")) return path.join(ROOT, source.slice(2))
  const [alias, ...rest] = source.split("/")
  const layer = alias.slice(1)
  return alias.startsWith("@") && LAYERS.includes(layer)
    ? path.join(ROOT, "src", layer, ...rest)
    : null
}

const isIndex = (name) => /^index(\.tsx?)?$/.test(name)

function findViolation(from, to, source) {
  const isGenerated =
    to.layer === "shared" && to.rest[0] === "api" && to.rest[1] === "generated"
  const canUseGenerated =
    from?.layer === "features" ||
    from?.layer === "entities" ||
    (from?.layer === "shared" && from.rest[0] === "api")
  if (isGenerated && !canUseGenerated) return "generated"

  // shared and app have no index files, except the one of the generated client
  const isFolder = to.rest.length < 2 || isIndex(to.rest.at(-1))
  const hasNoSlices = to.layer === "shared" || to.layer === "app"
  if (hasNoSlices && !isGenerated && isFolder) return "file"

  if (from && from.layer === to.layer && from.slice === to.slice) {
    return to.slice && !source.startsWith(".") ? "selfAlias" : null
  }
  if (from && from.layer === to.layer) return "crossImport"
  if (from && ORDER.indexOf(to.layer) < ORDER.indexOf(from.layer))
    return "upperLayer"

  const isPublicApi = to.rest.length === 0 || isIndex(to.rest.join("/"))
  if (to.slice && !isPublicApi) return "publicApi"

  return null
}

// The path of any kind of import. A computed one gives undefined
function getSource(node) {
  const sourceNode =
    node.source ??
    node.moduleReference?.expression ?? // import x = require("…")
    node.arguments?.[0] ?? // require("…")
    node.argument?.literal ??
    node.argument
  // A template string without substitutions
  if (
    sourceNode?.type === "TemplateLiteral" &&
    sourceNode.expressions.length === 0
  ) {
    return sourceNode.quasis[0].value.cooked
  }
  return sourceNode?.value
}

const boundaries = {
  meta: {
    type: "problem",
    schema: [],
    messages: {
      crossImport:
        "{{from}} cannot import {{to}}: they are on one layer. Join them in a layer above.",
      upperLayer: "{{from}} cannot import {{to}}: it is a layer above.",
      publicApi: "Import {{to}} only through its index.ts.",
      file: "Import the file itself: {{to}} has no index.ts.",
      selfAlias: "Inside a slice, use a relative path.",
      generated:
        "Only entities, features and shared/api can use the generated API client.",
    },
  },
  create(context) {
    const from = locate(context.filename)
    const name = (place) =>
      place ? [place.layer, place.slice].filter(Boolean).join("/") : "This file"

    function check(node) {
      const source = getSource(node)
      if (typeof source !== "string") return
      const file = resolveImport(source, context.filename)
      const to = file && locate(file)
      const messageId = to && findViolation(from, to, source)
      if (messageId)
        context.report({
          node,
          messageId,
          data: { from: name(from), to: name(to) },
        })
    }

    return {
      ImportDeclaration: check,
      ImportExpression: check,
      ExportNamedDeclaration: check,
      ExportAllDeclaration: check,
      TSImportType: check,
      TSImportEqualsDeclaration: check,
      'CallExpression[callee.name="require"]': check,
      // vi.mock("…"), vi.importActual("…") and the like
      'CallExpression[callee.object.name="vi"][callee.property.name=/^(do)?(un)?mock$|^import(Actual|Mock)$/i]':
        check,
    }
  },
}

export const fsdBoundaries = {
  files: ["{app,src}/**/*.{js,jsx,mjs,cjs,ts,tsx,mts,cts}"],
  // eslint-disable comments have no effect in these files
  linterOptions: { noInlineConfig: true },
  plugins: { fsd: { rules: { boundaries } } },
  rules: { "fsd/boundaries": "error" },
}
