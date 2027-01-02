import { QueryClientProvider } from "@tanstack/react-query"
import { render } from "@testing-library/react"
import type { ReactElement } from "react"

import { createQueryClient } from "./query-client"

// For tests: renders with a query client of its own, set up as in the app
export const renderWithApi = (ui: ReactElement) =>
  render(
    <QueryClientProvider client={createQueryClient()}>{ui}</QueryClientProvider>
  )
