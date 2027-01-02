import Link from "next/link"

import { cn } from "@shared/lib/utils"
import { buttonVariants } from "@shared/ui/button"

import { carryEmail } from "../model/helpers/carried-email"

// Words of a message that lead somewhere. Also for a button that stands among them
export const inlineLinkLook =
  "cursor-pointer rounded-sm underline outline-ring focus-visible:outline-2"

const looks = {
  // Words that stand alone. The type comes from `className`
  text: "rounded-sm text-primary outline-ring focus-visible:outline-2 active:text-primary-active",
  inline: inlineLinkLook,
  button: buttonVariants({ size: "touch", className: "flex w-full" }),
  quietButton: buttonVariants({ variant: "ghost", className: "flex w-full" }),
}

type AccessLinkProps = {
  href: "/sign-in" | "/sign-up" | "/request-password-reset"
  // What is typed now, read when the link is followed
  getEmail: () => string
  look?: keyof typeof looks
  className?: string
  children: string
}

// Leads from one access page to another and takes the typed email along
export const AccessLink = ({
  href,
  getEmail,
  look = "text",
  className,
  children,
}: AccessLinkProps) => (
  <Link
    href={href}
    onClick={() => carryEmail(getEmail())}
    className={cn(looks[look], className)}
  >
    {children}
  </Link>
)

// The line under sign-in and sign-up that leads to the other one
export const OtherPageLink = (
  props: Pick<AccessLinkProps, "href" | "getEmail" | "children">
) => (
  <p className="mt-6 flex min-h-6 items-center justify-center text-center">
    {/* The design has two spaces between the question and the answer */}
    <AccessLink {...props} className="type-body-strong whitespace-pre-wrap" />
  </p>
)
