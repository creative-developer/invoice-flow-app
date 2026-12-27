// jsdom has no Web Locks. One queue is enough for one tab; the tabs themselves are
// tested in Playwright
let queue: Promise<unknown> = Promise.resolve()

Object.defineProperty(navigator, "locks", {
  value: {
    request: (_name: string, action: () => Promise<unknown>) => {
      const result = queue.then(action)
      queue = result.catch(() => undefined)
      return result
    },
  },
})
