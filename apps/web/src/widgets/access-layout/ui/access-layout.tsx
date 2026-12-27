import Image from "next/image"
import type { ReactNode } from "react"

import { Logo } from "@shared/ui/logo"

import darkPanel from "./dark-panel.png"

// The frame of the access screens: the form beside the dark panel on a computer,
// only the logo and the form on a phone
export function AccessLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-svh lg:grid lg:grid-cols-2">
      <main className="flex min-h-svh min-w-0 flex-col px-6 pt-6 pb-28 sm:px-13 sm:pt-10">
        <Logo className="h-[31px] w-auto self-start" />
        <div className="mx-auto mt-12 w-full max-w-110 sm:my-auto sm:pt-8">
          {children}
        </div>
      </main>
      <aside className="hidden p-5 pl-4 lg:block">
        <div className="sticky top-5 h-[calc(100svh-40px)] overflow-hidden rounded-[20px] bg-panel">
          {/* Decoration: an example of an invoice */}
          <Image
            src={darkPanel}
            alt=""
            sizes="50vw"
            className="h-full w-full object-contain object-top"
          />
        </div>
      </aside>
    </div>
  )
}
