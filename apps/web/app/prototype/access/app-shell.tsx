"use client"
// PROTOTYPE, throwaway. A: a bar on every page. B: a step inside the page.
// C: a small card in the sidebar, and the blocked button explains itself in place.
import { Menu } from "@base-ui/react/menu"
import { Popover } from "@base-ui/react/popover"
import { ChevronDown, Files, LogOut, Mail, MailCheck, Search, Send, Settings, Upload, UserRound } from "lucide-react"
import { useState, type FormEvent, type ReactElement } from "react"

import { ConfirmToast, useConfirmToast } from "./confirm-toast"
import { Actions, Btn, Dialog, EMAIL, Field, Notice, TextLink } from "./parts"

type Go = (screen: string) => void

function Resend({ asButton }: { asButton?: boolean }) {
  const [clicks, setClicks] = useState(0)
  if (clicks > 0)
    return (
      <span role="status" className="inline-flex flex-wrap gap-x-2 text-sm font-semibold">
        {clicks === 1 ? "Sent. Check your inbox." : "Too many attempts. Try again in 1 minute."}
        {clicks === 1 && <TextLink className="underline" onClick={() => setClicks(2)}>Send again</TextLink>}
      </span>
    )
  return asButton
    ? <Btn onClick={() => setClicks(1)}>Send again</Btn>
    : <TextLink className="text-sm underline" onClick={() => setClicks(1)}>Send again</TextLink>
}

// What a button that needs a confirmed email does in each variant
function Guarded({ variant, confirmed, what, children }: { variant: string; confirmed: boolean; what: string; children: ReactElement<{ onClick?: () => void; disabled?: boolean }> }) {
  const [open, setOpen] = useState(false)
  const showToast = useConfirmToast()
  if (confirmed) return children
  if (variant === "D") return <span className="contents" onClickCapture={(event) => { event.stopPropagation(); showToast(what) }}>{children}</span>
  const text = <>Open the link we sent to <b className="font-semibold text-foreground">{EMAIL}</b>, then you can {what}.</>
  if (variant === "B") return <span title="Confirm your email first" className="contents [&>button]:pointer-events-none [&>button]:opacity-45">{children}</span>
  if (variant === "C")
    return (
      <Popover.Root>
        <Popover.Trigger render={children} />
        <Popover.Portal>
          <Popover.Positioner sideOffset={8} align="end" className="z-40">
            <Popover.Popup className="w-80 max-w-[calc(100vw-32px)] rounded-xl border bg-white p-4 text-sm leading-6 text-muted-foreground shadow-lg outline-none">
              <Popover.Title className="mb-1 font-semibold text-foreground">Confirm your email first</Popover.Title>
              <p className="mb-2">{text}</p>
              <Resend />
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
    )
  return (
    <>
      <span className="contents" onClickCapture={(event) => { event.stopPropagation(); setOpen(true) }}>{children}</span>
      <Dialog open={open} onClose={() => setOpen(false)} title="Confirm your email first">
        {text}
        <Actions><Btn kind="outline" onClick={() => setOpen(false)}>Close</Btn><Resend asButton /></Actions>
      </Dialog>
    </>
  )
}

function AccountMenu({ name, go, onSignOut, compact }: { name: string; go: Go; onSignOut: () => void; compact?: boolean }) {
  const avatar = <span className="grid size-[38px] shrink-0 place-items-center rounded-full bg-[#dadaf5] text-sm font-semibold text-[#453f78]">{name.split(/\s+/).slice(0, 2).map((word) => word[0]).join("").toUpperCase()}</span>
  const item = "flex h-10 cursor-pointer items-center gap-3 rounded-lg px-3 text-sm font-medium outline-none data-highlighted:bg-muted"
  return (
    <Menu.Root>
      <Menu.Trigger aria-label="Account menu" className={`flex cursor-pointer items-center gap-3 rounded-lg text-left outline-none focus-visible:ring-2 focus-visible:ring-ring ${compact ? "" : "w-full p-2 hover:bg-accent"}`}>
        {avatar}
        {!compact && <><span className="min-w-0 flex-1 text-[13px]"><b className="block truncate font-semibold">{name}</b><span className="text-xs text-muted-foreground">Workspace owner</span></span><ChevronDown size={16} /></>}
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner side={compact ? "bottom" : "top"} align={compact ? "end" : "start"} sideOffset={8} className="z-40">
          <Menu.Popup className="w-60 rounded-xl border bg-white p-1.5 text-foreground shadow-lg outline-none">
            <div className="border-b px-3 pt-1.5 pb-2.5 text-xs text-muted-foreground">{EMAIL}</div>
            <Menu.Item className={`${item} mt-1.5`} onClick={() => go("settings")}><UserRound size={17} />Profile</Menu.Item>
            <Menu.Item className={item} onClick={onSignOut}><LogOut size={17} />Sign out</Menu.Item>
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  )
}

function ChangePassword({ open, onClose, initial, go }: { open: boolean; onClose: () => void; initial: string; go: Go }) {
  const [step, setStep] = useState(initial)
  const [linkSent, setLinkSent] = useState(false)
  if (step === "done")
    return (
      <Dialog open={open} onClose={onClose} title="Password changed">
        Do you also want to sign out on your other devices?
        <Actions><Btn kind="outline" onClick={onClose}>Keep them signed in</Btn><Btn onClick={onClose}>Sign out other devices</Btn></Actions>
      </Dialog>
    )
  return (
    <Dialog open={open} onClose={onClose} title="Change password">
      <div className="mt-4 space-y-4 text-foreground">
        {step === "blocked" && (
          <Notice tone="error">Too many attempts. Try again in 43 minutes{linkSent ? "." : <>, or <TextLink className="!text-inherit underline" onClick={() => setLinkSent(true)}>get a reset link by email</TextLink>.</>}</Notice>
        )}
        {linkSent && <Notice tone="success">We sent a reset link to {EMAIL}.</Notice>}
        <Field label="Current password" type="password" autoComplete="current-password" error={step === "wrong" && "The current password is incorrect."} />
        <Field label="New password" type="password" autoComplete="new-password" hint="Use at least 8 characters." />
      </div>
      <Actions><Btn kind="outline" onClick={() => { onClose(); go("settings") }}>Cancel</Btn><Btn onClick={() => setStep("done")}>Change password</Btn></Actions>
    </Dialog>
  )
}

type ShellProps = { variant: string; page: "invoices" | "settings" | "members"; confirmed: boolean; state: string; go: Go }

export const AppShell = (props: ShellProps) => (
  <ConfirmToast isShown={props.variant === "D" && !props.confirmed} action={<Resend />}><Shell {...props} /></ConfirmToast>
)

function Shell({ variant, page, confirmed, state, go }: ShellProps) {
  const [signOut, setSignOut] = useState(state === "sign-out" || state === "sign-out-failed")
  const [password, setPassword] = useState(state.startsWith("password"))
  const [name, setName] = useState("Anna Park")
  const [draft, setDraft] = useState(name)
  const [isNameEmpty, setNameEmpty] = useState(false)
  const saveName = (event: FormEvent) => {
    event.preventDefault()
    const next = draft.trim()
    setNameEmpty(!next)
    if (!next) return
    setName(next)
    setDraft(next)
  }
  const upload = (label: string) => (
    <Guarded variant={variant} confirmed={confirmed} what="upload invoices"><Btn className="h-10"><Upload size={16} />{label}</Btn></Guarded>
  )
  const nav = "flex h-10 w-full cursor-pointer items-center gap-3 rounded-lg px-3 text-sm font-medium"
  const tab = (id: "settings" | "members", label: string) => (
    <button type="button" onClick={() => go(id)} className={`-mb-px cursor-pointer border-b-[3px] pb-4 text-sm font-semibold ${page === id ? "border-primary text-primary" : "border-transparent text-muted-foreground"}`}>{label}</button>
  )
  return (
    <div className="flex min-h-svh">
      <aside className="sticky top-0 hidden h-svh w-56 shrink-0 flex-col border-r bg-muted px-3 pt-6 pb-20 md:flex">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/prototype/X12976.svg" alt="InvoiceFlow" className="ml-3 h-7 self-start" />
        <div className="mt-6 rounded-lg border bg-white px-3 py-3 text-[13px] font-semibold">Anna&apos;s workspace</div>
        <nav className="mt-6 space-y-1">
          <button type="button" onClick={() => go("app")} className={`${nav} ${page === "invoices" ? "bg-accent text-primary" : ""}`}><Files size={18} />Invoices</button>
          <button type="button" onClick={() => go("settings")} className={`${nav} ${page !== "invoices" ? "bg-accent text-primary" : ""}`}><Settings size={18} />Settings</button>
        </nav>
        <div className="flex-1" />
        {variant === "C" && !confirmed && (
          <div className="mb-4 rounded-xl border bg-white p-3 text-xs leading-5 text-muted-foreground">
            <b className="flex items-center gap-2 text-[13px] font-semibold text-foreground"><Mail size={15} />Confirm your email</b>
            <p className="my-1.5 break-words">We sent a link to {EMAIL}.</p>
            <Resend />
          </div>
        )}
        <div className="border-t pt-3"><AccountMenu name={name} go={go} onSignOut={() => setSignOut(true)} /></div>
      </aside>

      <div className="min-w-0 flex-1 pb-28">
        <header className="flex h-[71px] items-center gap-3 border-b px-4 md:px-9">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/prototype/PxZN2.svg" alt="InvoiceFlow" className="size-7 md:hidden" />
          <span className="hidden items-center gap-3 text-sm text-muted-foreground md:flex"><Search size={17} />Search invoices or vendors</span>
          <span className="flex-1" />
          {upload("Upload")}
          <span className="md:hidden"><AccountMenu name={name} compact go={go} onSignOut={() => setSignOut(true)} /></span>
        </header>

        {variant === "A" && !confirmed && (
          <div role="status" className="flex flex-wrap items-center gap-x-4 gap-y-1 bg-[#fff4da] px-4 py-3 text-sm leading-6 text-[#512d0c] md:px-9">
            <Mail size={17} className="hidden sm:block" />
            <span className="min-w-0 sm:flex-1">Confirm your email to upload invoices and invite people. We sent a link to <b className="font-semibold">{EMAIL}</b>.</span>
            <Resend />
          </div>
        )}
        {variant === "C" && !confirmed && (
          <div className="flex items-center justify-between gap-3 border-b px-4 py-2.5 text-sm md:hidden"><span className="font-medium">Confirm your email</span><Resend /></div>
        )}

        <main className="px-4 pt-8 md:px-9">
          {page === "invoices" ? (
            <>
              <h1 className="text-3xl font-bold tracking-tight">Invoices</h1>
              {variant === "B" && !confirmed ? (
                <section className="mx-auto mt-16 max-w-md text-center">
                  <MailCheck size={48} strokeWidth={1.6} className="mx-auto text-primary" />
                  <h2 className="mt-6 text-2xl font-semibold tracking-tight">Confirm your email to start</h2>
                  <p className="mt-3 mb-7 text-sm leading-6 text-muted-foreground">We sent a link to <b className="font-semibold text-foreground">{EMAIL}</b>. Open it, then you can upload your first invoice.</p>
                  <Resend asButton />
                </section>
              ) : (
                <section className="mx-auto mt-16 max-w-md text-center">
                  <Files size={48} strokeWidth={1.6} className="mx-auto text-primary" />
                  <h2 className="mt-6 text-2xl font-semibold tracking-tight">No invoices yet</h2>
                  <p className="mt-3 mb-7 text-sm leading-6 text-muted-foreground">Upload a PDF to start reviewing extracted data.</p>
                  {upload("Upload invoices")}
                </section>
              )}
            </>
          ) : (
            <>
              <h1 className="text-3xl font-bold tracking-tight">Settings</h1>
              <p className="mt-3 text-sm text-muted-foreground">Manage your account and workspace preferences.</p>
              <div className="mt-8 flex gap-9 border-b">{tab("settings", "Profile")}{tab("members", "Members")}</div>
              <div className="mt-10 grid gap-6 lg:grid-cols-[1fr_2fr]">
                <h2 className="text-xl font-semibold tracking-tight">{page === "settings" ? "Personal information" : "Workspace members"}</h2>
                {page === "settings" ? (
                  <div className="space-y-5 rounded-xl border p-5 sm:p-7">
                    <form onSubmit={saveName} noValidate>
                      <Field label="Full name" autoComplete="name" maxLength={255} value={draft} onChange={(event) => setDraft(event.target.value)} error={isNameEmpty && "Enter your name."} />
                      <div className="mt-3 flex justify-end"><Btn type="submit" className="h-10" disabled={draft === name}>Save changes</Btn></div>
                    </form>
                    <Field label="Email address" readOnly defaultValue={EMAIL} hint={confirmed ? "Confirmed" : "Not confirmed yet"} />
                    <div className="flex items-center justify-between border-t pt-5 text-sm font-semibold">Password<Btn kind="outline" className="h-10" onClick={() => setPassword(true)}>Change password</Btn></div>
                    <div className="flex items-center justify-between border-t pt-5 text-sm font-semibold">Sign out<Btn kind="outline" className="h-10" onClick={() => setSignOut(true)}><LogOut size={16} />Sign out</Btn></div>
                  </div>
                ) : (
                  <div className="rounded-xl border p-5 sm:p-7">
                    {variant === "B" && !confirmed && <div className="mb-5"><Notice tone="info">Confirm your email to invite people. We sent a link to {EMAIL}. <Resend /></Notice></div>}
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start [&>div]:flex-1">
                      <Field label="Invite by email" type="email" placeholder="name@company.com" />
                      <span className="sm:pt-6"><Guarded variant={variant} confirmed={confirmed} what="invite people"><Btn className="w-full"><Send size={16} />Send invite</Btn></Guarded></span>
                    </div>
                  </div>
                )}
              </div>
            </>
          )}
        </main>
      </div>

      <Dialog open={signOut} onClose={() => setSignOut(false)} title="Sign out?">
        You will need your email and password to sign in again.
        {state === "sign-out-failed" && <div className="mt-4"><Notice tone="error">Could not sign you out. Please try again.</Notice></div>}
        <Actions><Btn kind="outline" onClick={() => setSignOut(false)}>Cancel</Btn><Btn onClick={() => go("sign-in")}>Sign out</Btn></Actions>
      </Dialog>
      <ChangePassword open={password} onClose={() => setPassword(false)} initial={state.replace("password-", "")} go={go} />
    </div>
  )
}
