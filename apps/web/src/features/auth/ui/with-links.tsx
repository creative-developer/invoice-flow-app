import { Fragment } from "react"

import { SUPPORT_EMAIL } from "@shared/config/support"

import { AccessLink } from "./access-link"

const pages = {
  "Sign in": "/sign-in",
  "reset your password": "/request-password-reset",
} as const

const isPage = (text: string): text is keyof typeof pages => text in pages

const LINKS = new RegExp(
  `(${[...Object.keys(pages), SUPPORT_EMAIL].join("|")})`
)

// Turns the words of an error that lead somewhere into links
export function withLinks(message: string | undefined, getEmail: () => string) {
  return message?.split(LINKS).map((text, index) => {
    if (isPage(text)) {
      return (
        <AccessLink
          key={index}
          href={pages[text]}
          getEmail={getEmail}
          className="text-inherit underline"
        >
          {text}
        </AccessLink>
      )
    }
    if (text === SUPPORT_EMAIL) {
      return (
        <a
          key={index}
          href={`mailto:${SUPPORT_EMAIL}`}
          className="font-semibold underline"
        >
          {SUPPORT_EMAIL}
        </a>
      )
    }
    return <Fragment key={index}>{text}</Fragment>
  })
}
