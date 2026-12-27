import Link from "next/link"

import { cn } from "@shared/lib/utils"
import { buttonVariants } from "@shared/ui/button"

import { carryEmail } from "../model/helpers/carried-email"

// Also for a button that stands among the words of a text
export const textLinkLook =
  "cursor-pointer rounded font-semibold text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"

type AccessLinkProps = {
  href: "/sign-in" | "/sign-up" | "/request-password-reset"
  // What is typed now, read when the link is followed
  getEmail: () => string
  look?: "text" | "button"
  className?: string
  children: string
}

// Leads from one access page to another and takes the typed email along
export function AccessLink({
  href,
  getEmail,
  look = "text",
  className,
  children,
}: AccessLinkProps) {
  return (
    <Link
      href={href}
      onClick={() => carryEmail(getEmail())}
      className={cn(
        look === "text" ? textLinkLook : buttonVariants({ size: "lg" }),
        className
      )}
    >
      {children}
    </Link>
  )
}
