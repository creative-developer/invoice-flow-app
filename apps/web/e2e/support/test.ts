import { randomInt, randomUUID } from "node:crypto"

import { test as base } from "@playwright/test"

import { CLIENT_IP_HEADER } from "./settings"

export { expect } from "@playwright/test"

type Person = { name: string; email: string; password: string }

type Fixtures = {
  // Someone who has not signed up yet, with an address no other test uses
  newPerson: Person
}

// Every test comes from an address of its own. Otherwise the limits of the API,
// such as 10 sign-ups an hour from one IP, would add up across the tests
export const test = base.extend<Fixtures>({
  extraHTTPHeaders: async ({}, provide) => {
    const ip = `10.${randomInt(256)}.${randomInt(256)}.${randomInt(256)}`
    await provide({ [CLIENT_IP_HEADER]: ip })
  },
  newPerson: async ({}, provide) => {
    await provide({
      name: "Anna Park",
      email: `anna-${randomUUID()}@example.com`,
      password: "quiet-river-41",
    })
  },
})
