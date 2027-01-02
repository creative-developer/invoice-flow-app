"use client"

import { QueryClientProvider } from "@tanstack/react-query"
import { useState, type ReactNode } from "react"

import { createQueryClient } from "@shared/api/query-client"

export function QueryProvider({ children }: { children: ReactNode }) {
  // In state, so that people never share a cache on the server
  const [client] = useState(createQueryClient)
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>
}
