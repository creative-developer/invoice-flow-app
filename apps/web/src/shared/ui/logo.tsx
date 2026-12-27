import Image from "next/image"

import logo from "./logo.svg"

export const Logo = ({ className }: { className?: string }) => (
  <Image src={logo} alt="InvoiceFlow" loading="eager" className={className} />
)
