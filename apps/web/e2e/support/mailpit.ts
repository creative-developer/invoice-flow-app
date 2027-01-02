import { expect } from "@playwright/test"

import { MAILPIT_URL } from "./settings"

async function getJson<T>(path: string): Promise<T> {
  const response = await fetch(`${MAILPIT_URL}/api/v1${path}`)
  if (!response.ok) throw new Error(`Mailpit answered ${response.status}`)
  return (await response.json()) as T
}

// Waits for a message to this address that links to the page, such as
// "/confirm-email", and returns the newest such link
export async function getEmailedLink(email: string, page: string) {
  let link: string | undefined
  await expect(async () => {
    const query = encodeURIComponent(`to:"${email}"`)
    const { messages } = await getJson<{ messages: { ID: string }[] }>(
      `/search?query=${query}`
    )
    for (const { ID } of messages) {
      const { HTML } = await getJson<{ HTML: string }>(`/message/${ID}`)
      const links = [...HTML.matchAll(/href="([^"]+)"/g)].map(([, url]) => url)
      link = links.find((url) => new URL(url).pathname === page)
      if (link) return
    }
    throw new Error(`No message to ${email} with a link to ${page}`)
  }).toPass({ timeout: 10_000 })
  return new URL(link!)
}
