"use client"

import { Button } from "@shared/ui/button"
import { Field } from "@shared/ui/field"
import { FormNotice } from "@shared/ui/form-notice"

import { useSignUpForm } from "../../model/hooks/use-sign-up-form"
import { signUpFieldTexts } from "../../model/schemas/sign-up-schema"
import { OtherPageLink } from "../access-link"
import { AccessForm, FormPage } from "../form-page"
import { withLinks } from "../with-links"

export function SignUpForm() {
  const { form, handleSubmit, isPending } = useSignUpForm()
  const { errors } = form.formState
  const getEmail = () => form.getValues("email")

  return (
    <FormPage
      place="signUp"
      title="Create your account"
      text="Start with 10 free invoices each month."
    >
      <AccessForm
        onSubmit={handleSubmit}
        notice={
          errors.root?.api && <FormNotice>{errors.root.api.message}</FormNotice>
        }
      >
        <Field
          label="Full name"
          autoComplete="name"
          error={errors.name?.message}
          {...form.register("name")}
        />
        <Field
          className="mt-5"
          label="Email address"
          type="email"
          autoComplete="email"
          error={withLinks(errors.email?.message, getEmail)}
          {...form.register("email")}
        />
        <Field
          className="mt-5"
          label="Password"
          type="password"
          autoComplete="new-password"
          hint={signUpFieldTexts.password}
          error={errors.password?.message}
          {...form.register("password")}
        />
        <Button
          type="submit"
          size="touch"
          className="mt-5 w-full"
          isLoading={isPending}
        >
          Sign up free
        </Button>
        <OtherPageLink href="/sign-in" getEmail={getEmail}>
          {"Already have an account?  Sign in"}
        </OtherPageLink>
      </AccessForm>
    </FormPage>
  )
}
