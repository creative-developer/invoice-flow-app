import { z } from "zod"

// The generated check refuses addresses that the API takes, such as o&m@example.com.
// This one is the browser's own, and the domain must have a dot
export const emailSchema = z
  .email({ pattern: z.regexes.html5Email })
  .regex(/@.+\../)
