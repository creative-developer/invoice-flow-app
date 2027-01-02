import { MutationCache, QueryCache, QueryClient } from "@tanstack/react-query"

import {
  ApiError,
  InvalidResponseError,
  NetworkError,
  isNotSignedIn,
} from "./http-client"
import { reportSessionExpired } from "./session"

// Two more attempts, after 1 and 2 seconds. After a timeout the person has already
// waited long enough, so they decide
function shouldRetry(failureCount: number, error: Error) {
  const isTemporary =
    (error instanceof NetworkError && !error.isTimeout) ||
    (error instanceof ApiError && error.status >= 500)
  return isTemporary && failureCount < 2
}

function reportError(error: Error) {
  if (isNotSignedIn(error)) reportSessionExpired()
  if (error instanceof InvalidResponseError) {
    // Only the codes: the values may be personal
    console.error(
      "The API answer does not match the contract",
      error.url,
      error.issues.map((issue) => issue.code)
    )
  }
}

export function createQueryClient() {
  return new QueryClient({
    queryCache: new QueryCache({ onError: reportError }),
    mutationCache: new MutationCache({ onError: reportError }),
    defaultOptions: {
      // "always": otherwise a request made offline waits silently for a connection
      // instead of failing, and a mutation is sent later on its own
      queries: { retry: shouldRetry, networkMode: "always" },
      mutations: { retry: false, networkMode: "always" },
    },
  })
}
