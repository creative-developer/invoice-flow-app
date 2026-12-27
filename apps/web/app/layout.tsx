import type { Metadata } from "next"
import { Inter } from "next/font/google"

import "@app/styles/globals.css"
import { QueryProvider } from "@app/providers/query-provider"

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" })

export const metadata: Metadata = {
  // Sends only the origin: an address can hold the token of an emailed link
  referrer: "strict-origin",
  title: { default: "InvoiceFlow", template: "%s · InvoiceFlow" },
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en" className={`${inter.variable} antialiased`}>
      <body>
        <QueryProvider>{children}</QueryProvider>
      </body>
    </html>
  )
}
