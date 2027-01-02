import type { ReactNode } from "react"

import { Logo } from "@shared/ui/logo"

import { DarkPanel } from "./dark-panel"

// The frame of the access screens: the form beside the dark panel on a computer,
// only the logo and the form on a phone. Each page takes its own place under the logo
export function AccessLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-svh lg:grid lg:grid-cols-[calc(50%+16px)_1fr]">
      <main className="flex min-h-svh min-w-0 flex-col pt-8 sm:pt-[41px]">
        <Logo className="ml-5 h-[31px] w-auto self-start sm:ml-13" />
        <div className="mx-auto flex w-full max-w-136 grow flex-col px-5 sm:px-13">
          {children}
        </div>
      </main>
      <div className="hidden py-5 pr-5 lg:block">
        <div className="sticky top-5 h-[calc(100svh-40px)]">
          <DarkPanel />
        </div>
      </div>
    </div>
  )
}
