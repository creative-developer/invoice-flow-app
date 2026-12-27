import { defineConfig } from "@hey-api/openapi-ts"

// The API contract is exported from FastAPI (`make openapi` at the repo root).
export default defineConfig({
  input: "../api/openapi.json",
  output: "src/shared/api/generated",
  plugins: [
    {
      name: "@hey-api/client-next",
      runtimeConfigPath: "./src/shared/api/config",
    },
    "@hey-api/sdk",
    "@hey-api/typescript",
  ],
})
