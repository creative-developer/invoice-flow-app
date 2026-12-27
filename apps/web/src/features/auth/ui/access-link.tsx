import Link from "next/link"

import { cn } from "@shared/lib/utils"

import { carryEmail } from "../model/helpers/carried-email"

type AccessLinkProps = {
  href: "/sign-in" | "/sign-up"
  // What is typed now, read when the link is followed
  getEmail: () => string
  className?: string
  children: string
}

// Leads from one access page to another and takes the typed email along
export function AccessLink({
  href,
  getEmail,
  className,
  children,
}: AccessLinkProps) {
  return (
    <Link
      href={href}
      onClick={() => carryEmail(getEmail())}
      className={cn(
        "rounded font-semibold text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring",
        className
      )}
    >
      {children}
    </Link>
  )
}
