import { SignInForm } from "@features/auth"

export function SignInScreen() {
  return (
    <>
      <h1 className="text-[28px] leading-9 font-bold tracking-tight sm:text-3xl">
        Sign in
      </h1>
      <p className="mt-3 mb-8 text-sm leading-6 text-muted-foreground">
        Continue to your workspace.
      </p>
      <SignInForm />
    </>
  )
}
