import path from "node:path"

import nextTs from "eslint-config-next/typescript"
import { RuleTester } from "eslint"
import { afterAll, describe, it } from "vitest"

import { fsdBoundaries } from "./fsd-boundaries.mjs"

RuleTester.afterAll = afterAll
RuleTester.describe = describe
RuleTester.it = it

// The parser that `pnpm lint` uses for TypeScript
const { parser } = nextTs.find(
  (config) => config.languageOptions?.parser
).languageOptions
const ruleTester = new RuleTester({ languageOptions: { parser } })

const inApp = (file) => path.resolve(import.meta.dirname, "..", file)

const SIGN_IN_FORM = "src/features/auth/ui/sign-in-form/sign-in-form.tsx"
const SIGN_IN_SCREEN = "src/screens/sign-in/ui/sign-in-screen.tsx"
const CURRENT_PERSON = "src/entities/current-person/api/use-current-person.ts"
const BUTTON = "src/shared/ui/button.tsx"
const PROVIDER = "src/app/providers/query-provider.tsx"
const ROUTE = "app/(guest)/sign-in/page.tsx"

const allowed = (name, file, source) => ({
  name,
  filename: inApp(file),
  code: `import { x } from "${source}"`,
})

const refused = (name, file, source, messageId) => ({
  ...allowed(name, file, source),
  errors: [{ messageId }],
})

const run = (name, tests) =>
  ruleTester.run(name, fsdBoundaries.plugins.fsd.rules.boundaries, {
    valid: [],
    invalid: [],
    ...tests,
  })

run("layers", {
  valid: [
    allowed("a screen uses a feature", SIGN_IN_SCREEN, "@features/auth"),
    allowed(
      "a feature uses an entity",
      SIGN_IN_FORM,
      "@entities/current-person"
    ),
    allowed("a feature uses shared", SIGN_IN_FORM, "@shared/ui/button"),
    allowed("the app layer uses shared", PROVIDER, "@shared/api/query-client"),
    allowed("a route uses a screen", ROUTE, "@screens/sign-in"),
    allowed(
      "a route uses the app layer",
      ROUTE,
      "@app/providers/query-provider"
    ),
    allowed(
      "a relative path to a lower layer",
      SIGN_IN_FORM,
      "../../../../shared/ui/button"
    ),
  ],
  invalid: [
    refused("shared uses a feature", BUTTON, "@features/auth", "upperLayer"),
    refused(
      "an entity uses a feature",
      CURRENT_PERSON,
      "@features/auth",
      "upperLayer"
    ),
    refused(
      "a feature uses a widget",
      SIGN_IN_FORM,
      "@widgets/header",
      "upperLayer"
    ),
    refused(
      "a widget uses a screen",
      "src/widgets/header/index.ts",
      "@screens/sign-in",
      "upperLayer"
    ),
    refused(
      "a screen uses the app layer",
      SIGN_IN_SCREEN,
      "@app/providers/query-provider",
      "upperLayer"
    ),
    refused(
      "a relative path to a layer above",
      BUTTON,
      "../../features/auth",
      "upperLayer"
    ),
    refused(
      "the root alias to a layer above",
      BUTTON,
      "@/src/features/auth",
      "upperLayer"
    ),
  ],
})

run("slices of one layer", {
  invalid: [
    refused("by alias", SIGN_IN_FORM, "@features/invoices", "crossImport"),
    refused(
      "by a relative path",
      SIGN_IN_FORM,
      "../../../invoices",
      "crossImport"
    ),
    refused(
      "by the root alias",
      SIGN_IN_FORM,
      "@/src/features/invoices",
      "crossImport"
    ),
  ],
})

run("the public interface of a slice", {
  valid: [
    allowed("its folder", ROUTE, "@features/auth"),
    allowed("its index file", ROUTE, "@features/auth/index"),
    allowed(
      "its folder by a relative path",
      ROUTE,
      "../../../src/features/auth"
    ),
  ],
  invalid: [
    refused(
      "a file inside, from a screen",
      SIGN_IN_SCREEN,
      "@features/auth/ui/sign-in-form/sign-in-form",
      "publicApi"
    ),
    refused(
      "a file inside, from a route",
      ROUTE,
      "@features/auth/ui/sign-in-form/sign-in-form",
      "publicApi"
    ),
    refused(
      "a file inside, by a relative path",
      ROUTE,
      "../../../src/features/auth/model/schemas/sign-in-schema",
      "publicApi"
    ),
    refused(
      "an index file deeper inside",
      SIGN_IN_SCREEN,
      "@features/auth/ui/index",
      "publicApi"
    ),
  ],
})

run("inside one slice", {
  valid: [
    allowed(
      "a relative path",
      SIGN_IN_FORM,
      "../../model/hooks/use-sign-in-form"
    ),
    allowed(
      "shared has no slices, so its alias is fine",
      "src/shared/ui/dialog.tsx",
      "@shared/ui/button"
    ),
  ],
  invalid: [
    refused(
      "its own alias",
      SIGN_IN_FORM,
      "@features/auth/model/hooks/use-sign-in-form",
      "selfAlias"
    ),
    refused(
      "its own public interface",
      SIGN_IN_FORM,
      "@features/auth",
      "selfAlias"
    ),
  ],
})

run("the generated client", {
  valid: [
    allowed("from an entity", CURRENT_PERSON, "@shared/api/generated/model"),
    allowed("from a feature", SIGN_IN_FORM, "@shared/api/generated/model"),
    allowed(
      "from shared/api",
      "src/shared/api/http-client.ts",
      "./generated/model"
    ),
    allowed(
      "the rest of shared/api from a screen",
      SIGN_IN_SCREEN,
      "@shared/api/error-messages"
    ),
  ],
  invalid: [
    refused("from a route", ROUTE, "@shared/api/generated/model", "generated"),
    refused(
      "from a screen",
      SIGN_IN_SCREEN,
      "@shared/api/generated/model",
      "generated"
    ),
    refused(
      "from a widget",
      "src/widgets/header/index.ts",
      "@shared/api/generated/model",
      "generated"
    ),
    refused(
      "from the app layer",
      PROVIDER,
      "@shared/api/generated/model",
      "generated"
    ),
    refused(
      "from the rest of shared",
      BUTTON,
      "../api/generated/model",
      "generated"
    ),
  ],
})

const TO_FEATURE = "@features/auth"

run("Next.js routes", {
  valid: [allowed("a route uses a file beside it", ROUTE, "./helper")],
  invalid: [
    refused(
      "from shared, by the root alias",
      BUTTON,
      "@/app/page",
      "upperLayer"
    ),
    refused(
      "from the app layer, by a relative path",
      PROVIDER,
      "../../../app/page",
      "upperLayer"
    ),
  ],
})

run("layers without slices", {
  valid: [
    allowed(
      "the index of the generated client",
      CURRENT_PERSON,
      "@shared/api/generated"
    ),
  ],
  invalid: [
    refused("a folder of shared", SIGN_IN_FORM, "@shared/ui", "file"),
    refused(
      "an index file of shared",
      SIGN_IN_FORM,
      "@shared/ui/index",
      "file"
    ),
    refused(
      "a folder of shared, by a relative path",
      SIGN_IN_FORM,
      "../../../../shared/ui",
      "file"
    ),
    refused("a folder of the app layer", ROUTE, "@app/providers", "file"),
    refused("a folder of shared, from shared", BUTTON, "@shared/lib", "file"),
  ],
})

run("every kind of import", {
  valid: [
    { name: "a package", filename: inApp(BUTTON), code: 'import "react"' },
    {
      name: "a package with a scope",
      filename: inApp(BUTTON),
      code: 'import { Button } from "@base-ui/react/button"',
    },
    {
      name: "a computed path cannot be checked",
      filename: inApp(BUTTON),
      code: "import(path)",
    },
    {
      name: "an export without a path",
      filename: inApp(BUTTON),
      code: "export const x = 1",
    },
  ],
  invalid: Object.entries({
    "a side effect": `import "${TO_FEATURE}"`,
    "a type": `import type { X } from "${TO_FEATURE}"`,
    "a dynamic import": `import("${TO_FEATURE}")`,
    "a dynamic import with a template string": `import(\`${TO_FEATURE}\`)`,
    "a named re-export": `export { x } from "${TO_FEATURE}"`,
    "a full re-export": `export * from "${TO_FEATURE}"`,
    "an import inside a type": `type X = import("${TO_FEATURE}").X`,
    "import with require": `import x = require("${TO_FEATURE}")`,
    "a module replaced in a test": `vi.mock("${TO_FEATURE}")`,
    "a real module in a test": `vi.importActual("${TO_FEATURE}")`,
    require: `const x = require("${TO_FEATURE}")`,
  }).map(([name, code]) => ({
    name,
    code,
    filename: inApp(BUTTON),
    errors: [{ messageId: "upperLayer" }],
  })),
})
