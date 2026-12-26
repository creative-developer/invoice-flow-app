"use client"
// PROTOTYPE, throwaway
import { LoaderCircle } from "lucide-react"
import type { ReactNode } from "react"

import { Btn, EMAIL, Field, Notice, TextLink } from "./parts"

type Go = (screen: string) => void

function Layout({ title, text, children }: { title: string; text?: ReactNode; children?: ReactNode }) {
  return (
    <div className="min-h-svh lg:grid lg:grid-cols-2">
      <main className="flex min-h-svh flex-col px-6 pt-6 pb-28 sm:px-[52px] sm:pt-10">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/prototype/X12976.svg" alt="InvoiceFlow" className="h-[31px] self-start" />
        <div className="mx-auto mt-12 w-full max-w-[440px] sm:my-auto sm:pt-8">
          <h1 className="text-[28px] leading-9 font-bold tracking-tight sm:text-3xl">{title}</h1>
          {text && <p className="mt-3 text-sm leading-6 text-muted-foreground">{text}</p>}
          <div className="mt-8 space-y-5">{children}</div>
        </div>
      </main>
      <aside className="hidden p-5 pl-4 lg:block">
        <div className="sticky top-5 h-[calc(100svh-40px)] overflow-hidden rounded-[20px] bg-[#102f2a]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/prototype/c8lre.png" alt="" className="h-full w-full object-contain object-top" />
        </div>
      </aside>
    </div>
  )
}

const Under = ({ children }: { children: ReactNode }) => (
  <p className="pt-2 text-center text-sm font-medium text-muted-foreground">{children}</p>
)

export function SignIn({ state, go }: { state: string; go: Go }) {
  return (
    <Layout title="Sign in" text="Continue to your workspace.">
      {state === "blocked" && (
        <Notice tone="error">Too many attempts. Try again in 43 minutes, or <TextLink className="!text-inherit underline" onClick={() => go("request-reset")}>reset your password</TextLink>.</Notice>
      )}
      {state === "ended" && <Notice tone="info">Your session has ended. Please sign in again.</Notice>}
      {state === "confirm" && <Notice tone="info">Sign in to confirm your email.</Notice>}
      {state === "reset-done" && <Notice tone="success">Password changed. Sign in with your new password.</Notice>}
      {state === "offline" && <Notice tone="error">Could not reach the server. Please try again.</Notice>}
      <Field label="Email address" type="email" autoComplete="email" defaultValue={EMAIL} />
      <Field label="Password" type="password" autoComplete="current-password" defaultValue="long-password"
        error={state === "wrong" && "Email or password is incorrect."}
        aside={<TextLink className="text-[13px]" onClick={() => go("request-reset")}>Forgot password?</TextLink>} />
      <label className="flex min-h-6 cursor-pointer items-center gap-3 text-sm font-medium">
        <input type="checkbox" className="size-[18px] accent-primary" /> Remember me for 30 days
      </label>
      <Btn className="h-12 w-full" onClick={() => go(state === "confirm" ? "confirm-loading" : "app")}>Sign in</Btn>
      <Under>New to InvoiceFlow? <TextLink onClick={() => go("sign-up")}>Sign up free</TextLink></Under>
    </Layout>
  )
}

export function SignUp({ state, go }: { state: string; go: Go }) {
  const emailError = {
    taken: <>This email already has an account. <TextLink className="!text-inherit underline" onClick={() => go("sign-in")}>Sign in</TextLink> or <TextLink className="!text-inherit underline" onClick={() => go("request-reset")}>reset your password</TextLink>.</>,
    disposable: <>Please use a permanent email address. If this one is permanent, write to <a className="font-semibold underline" href="mailto:support@invoiceflow.example">support@invoiceflow.example</a>.</>,
    invalid: "Enter a valid email address.",
  }[state]
  const passwordError = {
    invalid: "Use at least 8 characters.",
    common: "This password is too common. Choose a less predictable one.",
    long: "Use at most 128 characters.",
  }[state]
  return (
    <Layout title="Create your account" text="Start with 10 free invoices each month.">
      {state === "limit" && <Notice tone="error">Too many attempts. Try again in 25 minutes.</Notice>}
      <Field label="Full name" autoComplete="name" defaultValue={state === "invalid" ? "" : "Anna Park"} error={state === "invalid" && "Enter your name."} />
      <Field label="Email address" type="email" autoComplete="email" defaultValue={state === "invalid" ? "anna@" : state === "disposable" ? "anna@mailinator.com" : EMAIL} error={emailError} />
      <Field label="Password" type="password" autoComplete="new-password" defaultValue={state === "invalid" ? "short" : "password"} hint="Use at least 8 characters." error={passwordError} />
      <Btn className="h-12 w-full" onClick={() => go("app")}>Sign up free</Btn>
      <Under>Already have an account? <TextLink onClick={() => go("sign-in")}>Sign in</TextLink></Under>
    </Layout>
  )
}

export const RequestReset = ({ go }: { go: Go }) => (
  <Layout title="Reset password" text="Enter your email to receive a reset link.">
    <Field label="Email address" type="email" autoComplete="email" defaultValue={EMAIL} />
    <Btn className="h-12 w-full" onClick={() => go("check-email")}>Send reset link</Btn>
    <Under><TextLink onClick={() => go("sign-in")}>Back to sign in</TextLink></Under>
  </Layout>
)

export const CheckEmail = ({ go }: { go: Go }) => (
  <Layout title="Check your email" text={<>If <b className="font-semibold text-foreground">{EMAIL}</b> has an account, we sent a link. It works for 1 hour.</>}>
    <Btn className="h-12 w-full" onClick={() => go("sign-in")}>Back to sign in</Btn>
    <Under>Nothing arrived? Check your spam folder or <TextLink onClick={() => go("request-reset")}>try again</TextLink>.</Under>
  </Layout>
)

export function ResetPassword({ state, go }: { state: string; go: Go }) {
  if (state === "expired")
    return (
      <Layout title="This link no longer works" text="This link has expired or has already been used.">
        <Btn className="h-12 w-full" onClick={() => go("request-reset")}>Request a new link</Btn>
        <Under><TextLink onClick={() => go("sign-in")}>Back to sign in</TextLink></Under>
      </Layout>
    )
  return (
    <Layout title="Set a new password" text="You will be signed out on all devices.">
      <Field label="New password" type="password" autoComplete="new-password" defaultValue="password" hint="Use at least 8 characters."
        error={state === "common" && "This password is too common. Choose a less predictable one."} />
      <Btn className="h-12 w-full" onClick={() => go("sign-in-reset-done")}>Save password</Btn>
    </Layout>
  )
}

export function ConfirmEmail({ state, go }: { state: string; go: Go }) {
  const open = <Btn className="h-12 w-full" onClick={() => go("app-confirmed")}>Go to InvoiceFlow</Btn>
  switch (state) {
    case "loading":
      return (
        <Layout title="Confirming your email">
          <button type="button" aria-label="Continue the prototype" onClick={() => go("confirm-done")}>
            <LoaderCircle className="animate-spin text-primary" size={28} />
          </button>
        </Layout>
      )
    case "expired":
      return (
        <Layout title="This link no longer works" text="This link has expired or has already been used.">
          <Btn className="h-12 w-full" onClick={() => go("confirm-sent")}>Send a new link</Btn>
        </Layout>
      )
    case "sent":
      return <Layout title="Check your email" text={<>We sent a new link to <b className="font-semibold text-foreground">{EMAIL}</b>. It works for 24 hours.</>}>{open}</Layout>
    case "already":
      return <Layout title="Your email is already confirmed">{open}</Layout>
    case "other":
      return <Layout title="This link is for a different account">{open}</Layout>
    default:
      return <Layout title="Email confirmed" text="You can now upload invoices and invite people.">{open}</Layout>
  }
}

export const NoServer = () => (
  <Layout title="Could not reach the server"><Btn className="h-12 w-full">Try again</Btn></Layout>
)
