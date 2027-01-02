import type { CurrentPerson } from "./generated/model"

// For tests: the answer of /me about someone who has just signed up
export const createTestPerson = (
  changes: Partial<CurrentPerson> = {}
): CurrentPerson => ({
  id: "0b0e7a52-3f0e-4c3b-8f0f-2f3f0d3f5a11",
  name: "Anna Park",
  email: "anna@example.com",
  email_confirmed: false,
  workspaces: [],
  ...changes,
})
