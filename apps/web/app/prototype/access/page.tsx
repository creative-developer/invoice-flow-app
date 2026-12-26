// PROTOTYPE, throwaway. Question (#26): what do the access screens look like and say?
// The access forms follow the Pencil design. Four variants (D, the toast, was asked for by the user), switchable via ?variant=,
// of the one thing the design lacks: how the app shows an unconfirmed email.
import { Inter } from "next/font/google"
import { notFound } from "next/navigation"
import { Suspense } from "react"

import { Prototype } from "./prototype"
import "./prototype.css"

const inter = Inter({ subsets: ["latin"] })

export default function Page() {
  if (process.env.NODE_ENV === "production") notFound()
  return (
    <div className={`proto ${inter.className}`}>
      <Suspense>
        <Prototype />
      </Suspense>
    </div>
  )
}
