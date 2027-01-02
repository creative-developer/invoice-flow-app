import Link from "next/link"

import { buttonVariants } from "@shared/ui/button"

// `replace`, so that the Back button does not open the used link again
export const GoToApp = () => (
  <Link
    href="/"
    replace
    className={buttonVariants({ size: "touch", className: "w-full" })}
  >
    Go to InvoiceFlow
  </Link>
)
