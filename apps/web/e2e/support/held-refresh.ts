import { createServer, request, type IncomingMessage } from "node:http"
import type { AddressInfo } from "node:net"
import { buffer } from "node:stream/consumers"
import { setTimeout as wait } from "node:timers/promises"

import type { BrowserContext } from "@playwright/test"

import { API_URL } from "./settings"

// Passes a request on to the API as it is, and gives its whole answer
async function forward(incoming: IncomingMessage) {
  const body = await buffer(incoming)
  const answer = await new Promise<IncomingMessage>((resolve, reject) => {
    request(`${API_URL}${incoming.url}`, {
      method: incoming.method,
      headers: incoming.headers,
    })
      .on("response", resolve)
      .on("error", reject)
      .end(body)
  })
  return { answer, body: await buffer(answer) }
}

// Puts a small proxy before the API for refreshes and sign-outs. The API answers a
// refresh at once, but the browser gets that answer only right after the answer to a
// sign-out, or after `releaseIfNoSignOut`. A proxy, because `route.fetch` would store the cookies
// before the answer reaches the page
export async function holdRefresh(context: BrowserContext) {
  const held = Promise.withResolvers<void>()
  const signOutSent = Promise.withResolvers<void>()
  const released = Promise.withResolvers<void>()

  const proxy = createServer(async (incoming, outgoing) => {
    const isRefresh = incoming.url?.endsWith("/refresh")
    if (!isRefresh) signOutSent.resolve()
    const { answer, body } = await forward(incoming)
    if (isRefresh) {
      held.resolve()
      await released.promise
    }
    outgoing.writeHead(answer.statusCode!, answer.headers)
    outgoing.end(body, () => {
      if (!isRefresh) released.resolve()
    })
  })
  await new Promise<void>((resolve) =>
    proxy.listen(0, "localhost", () => resolve())
  )
  const { port } = proxy.address() as AddressInfo

  await context.route(/\/api\/v1\/auth\/(refresh|sign-out)$/, async (route) => {
    const url = new URL(route.request().url())
    url.port = String(port)
    await route.continue({ url: url.href })
  })

  return {
    // The API has renewed the session, and the browser does not know it yet
    held: held.promise,
    // With the lock a sign-out waits for the refresh, so nothing comes and the refresh
    // has to be let go. Without it the sign-out comes now, and is answered first
    releaseIfNoSignOut: async () => {
      const isSent = await Promise.race([
        signOutSent.promise.then(() => true),
        wait(1000, false),
      ])
      if (!isSent) released.resolve()
    },
    close: () => {
      proxy.closeAllConnections()
      proxy.close()
    },
  }
}
