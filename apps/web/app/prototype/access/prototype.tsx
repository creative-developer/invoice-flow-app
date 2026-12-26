"use client"
// PROTOTYPE, throwaway
import { ChevronLeft, ChevronRight, Monitor, Smartphone } from "lucide-react"
import { useRouter, useSearchParams } from "next/navigation"
import { useEffect, type ReactNode } from "react"

import { AppShell } from "./app-shell"
import { CheckEmail, ConfirmEmail, NoServer, RequestReset, ResetPassword, SignIn, SignUp } from "./guest"

const GROUPS: Record<string, [string, string][]> = {
  "App, email not confirmed (A/B/C/D)": [["app", "Invoices"], ["members", "Settings: members"], ["settings", "Settings: profile"]],
  "Sign-up": [["sign-up", "Form"], ["sign-up-invalid", "Invalid fields"], ["sign-up-taken", "Email taken"], ["sign-up-disposable", "Temporary email"], ["sign-up-common", "Common password"], ["sign-up-long", "Password too long"], ["sign-up-limit", "Too many attempts"]],
  "Sign-in": [["sign-in", "Form"], ["sign-in-wrong", "Wrong email or password"], ["sign-in-blocked", "Blocked"], ["sign-in-ended", "Session ended"], ["sign-in-offline", "No answer"]],
  "Confirm email": [["sign-in-confirm", "Link opened, not signed in"], ["confirm-loading", "Confirming"], ["confirm-done", "Confirmed"], ["confirm-expired", "Link does not work"], ["confirm-sent", "New link sent"], ["confirm-already", "Already confirmed"], ["confirm-other", "Different account"]],
  "Password recovery": [["request-reset", "Request a link"], ["check-email", "Check your email"], ["reset", "New password"], ["reset-common", "Common password"], ["reset-expired", "Link does not work"], ["sign-in-reset-done", "Password changed"]],
  "Signed in": [["app-confirmed", "Invoices, confirmed"], ["app-sign-out", "Sign out?"], ["app-sign-out-failed", "Sign-out failed"], ["settings-password-form", "Change password"], ["settings-password-wrong", "Wrong current password"], ["settings-password-blocked", "Change blocked"], ["settings-password-done", "Password changed"]],
  Other: [["no-server", "Server does not answer"]],
}
const VARIANTS: Record<string, string> = { A: "Bar on every page", B: "Step inside the page", C: "Sidebar card", D: "Toast" }

export function Prototype() {
  const router = useRouter()
  const params = useSearchParams()
  const screen = params.get("screen") ?? "app"
  const variant = params.get("variant") ?? "D"
  const isPhone = params.get("device") === "phone"
  const isBare = params.has("bare")

  const set = (changes: Record<string, string>) => {
    const next = new URLSearchParams(params)
    for (const [key, value] of Object.entries(changes)) next.set(key, value)
    router.push(`/prototype/access?${next}`)
  }
  const go = (to: string) => set({ screen: to })
  const cycle = (step: number) => set({ variant: "ABCD"[("ABCD".indexOf(variant) + step + 4) % 4] })

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.target as HTMLElement).closest("input, select, textarea, [role=menu]")) return
      if (event.key === "ArrowLeft") cycle(-1)
      if (event.key === "ArrowRight") cycle(1)
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  })

  const after = (prefix: string) => screen.slice(prefix.length).replace(/^-/, "")
  let content: ReactNode
  if (screen.startsWith("sign-up")) content = <SignUp state={after("sign-up")} go={go} />
  else if (screen.startsWith("sign-in")) content = <SignIn state={after("sign-in")} go={go} />
  else if (screen.startsWith("confirm")) content = <ConfirmEmail state={after("confirm")} go={go} />
  else if (screen.startsWith("reset")) content = <ResetPassword state={after("reset")} go={go} />
  else if (screen === "request-reset") content = <RequestReset go={go} />
  else if (screen === "check-email") content = <CheckEmail go={go} />
  else if (screen === "no-server") content = <NoServer />
  else {
    const page = screen.startsWith("settings") ? "settings" : screen === "members" ? "members" : "invoices"
    const state = after(page === "settings" ? "settings" : page === "members" ? "members" : "app")
    content = <AppShell variant={variant} page={page} confirmed={state !== ""} state={state} go={go} />
  }

  if (isBare) return <div key={screen + variant}>{content}</div>
  const inner = new URLSearchParams({ screen, variant, bare: "1" })
  return (
    <>
      {isPhone ? (
        <div className="flex min-h-svh justify-center bg-[#e8edeb] pt-6 pb-24">
          <iframe title="Phone" src={`/prototype/access?${inner}`} className="h-[844px] w-[390px] rounded-[32px] border-8 border-[#172e2b] bg-white" />
        </div>
      ) : <div key={screen + variant}>{content}</div>}

      <div className="fixed bottom-4 left-1/2 z-[60] flex max-w-[calc(100vw-16px)] -translate-x-1/2 items-center gap-1 rounded-full bg-black p-1.5 text-xs font-medium text-white shadow-2xl">
        <button type="button" aria-label="Previous variant" className="cursor-pointer p-2" onClick={() => cycle(-1)}><ChevronLeft size={16} /></button>
        <span className="hidden w-40 text-center sm:block">{variant} ({VARIANTS[variant]})</span><span className="sm:hidden">{variant}</span>
        <button type="button" aria-label="Next variant" className="cursor-pointer p-2" onClick={() => cycle(1)}><ChevronRight size={16} /></button>
        <select aria-label="Screen" value={screen} onChange={(event) => go(event.target.value)} className="h-8 min-w-0 max-w-64 cursor-pointer rounded-full bg-white px-3 text-black">
          {Object.entries(GROUPS).map(([group, items]) => (
            <optgroup key={group} label={group}>{items.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</optgroup>
          ))}
        </select>
        <button type="button" aria-label={isPhone ? "Desktop view" : "Phone view"} className="cursor-pointer p-2" onClick={() => set({ device: isPhone ? "desktop" : "phone" })}>{isPhone ? <Monitor size={16} /> : <Smartphone size={16} />}</button>
      </div>
    </>
  )
}
