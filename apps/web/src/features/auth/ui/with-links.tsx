import { Fragment } from "react"

import { linkWords } from "@shared/api/error-messages"

import { AccessLink, inlineLinkLook } from "./access-link"

const pages = new Map([
  [linkWords.signIn, "/sign-in"],
  [linkWords.resetPassword, "/request-password-reset"],
] as const)

const LINKS = new RegExp(`(${Object.values(linkWords).join("|")})`)

// Turns the words of an error that lead somewhere into links
export function withLinks(message: string | undefined, getEmail: () => string) {
  return message?.split(LINKS).map((text, index) => {
    const page = pages.get(text)
    if (page) {
      return (
        <AccessLink key={index} href={page} getEmail={getEmail} look="inline">
          {text}
        </AccessLink>
      )
    }
    if (text === linkWords.support) {
      return (
        <a
          key={index}
          href={`mailto:${linkWords.support}`}
          className={inlineLinkLook}
        >
          {linkWords.support}
        </a>
      )
    }
    return <Fragment key={index}>{text}</Fragment>
  })
}
