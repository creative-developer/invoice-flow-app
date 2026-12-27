import { SignUpForm } from "@features/auth"

export function SignUpScreen() {
  return (
    <>
      <h1 className="text-[28px] leading-9 font-bold tracking-tight sm:text-3xl">
        Create your account
      </h1>
      <p className="mt-3 mb-8 text-sm leading-6 text-muted-foreground">
        Start with 10 free invoices each month.
      </p>
      <SignUpForm />
    </>
  )
}
