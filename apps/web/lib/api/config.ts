import type { CreateClientConfig } from "./generated/client.gen"

export const createClientConfig: CreateClientConfig = (config) => ({
  ...config,
  baseUrl: process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000",
  // The API is on another origin, and the session travels only in its cookies
  credentials: "include",
})
