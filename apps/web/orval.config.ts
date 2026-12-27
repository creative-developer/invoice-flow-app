import { defineConfig } from "orval"

const generated = "src/shared/api/generated"

export default defineConfig({
  api: {
    input: { target: "../api/openapi.json" },
    output: {
      mode: "tags-split",
      target: `${generated}/endpoints`,
      // Zod schemas instead of plain types; the types are inferred from them
      schemas: { path: `${generated}/model`, type: "zod" },
      client: "react-query",
      // Only the shape of the generated calls. axios sends the requests; with
      // "axios" here Orval 8.55 would not pass the response schema
      httpClient: "fetch",
      clean: true,
      override: {
        mutator: { path: "src/shared/api/http-client.ts", name: "httpClient" },
        // Passes the response schema to httpClient, which checks the answer
        includeSchemaInArguments: true,
        fetch: {
          runtimeValidation: true,
          // Hooks return the body itself, not { data, status, headers }
          includeHttpResponseReturnType: false,
        },
      },
    },
  },
})
