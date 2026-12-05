import { standardSchemaResolver } from "@hookform/resolvers/standard-schema"
import { ArrowLeft } from "lucide-react"
import { useState } from "react"
import { FormProvider, useForm } from "react-hook-form"

import { Button } from "@/components/ui/button"
import { DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { localizeHref, m } from "@/i18n"
import {
  PASSWORD_MAX_LENGTH,
  type PasswordResetRequestForm,
  PasswordResetRequestFormSchema,
  type PasswordSignInForm,
  PasswordSignInFormSchema,
  type PasswordSignUpForm,
  PasswordSignUpFormSchema,
} from "@/lib/auth/password"
import {
  usePasswordSignInMutation,
  usePasswordSignUpMutation,
  useRequestPasswordResetMutation,
} from "@/lib/hooks/use-auth-mutations"

import { AuthField, FormError, NewPasswordFields } from "./auth-field"
import { CheckInbox } from "./check-inbox"

type Step =
  | { name: "sign-in"; accountCreated: boolean }
  | { name: "sign-up" }
  | { name: "forgot" }
  | { name: "email-sent"; purpose: "verify" | "reset" }

export function PasswordSignIn({
  callbackUrl,
  verifiesEmail,
  onBack,
}: {
  callbackUrl: string
  verifiesEmail: boolean
  onBack: () => void
}) {
  const [step, setStep] = useState<Step>({
    name: "sign-in",
    accountCreated: false,
  })
  const signIn = () => setStep({ name: "sign-in", accountCreated: false })

  switch (step.name) {
    case "sign-in":
      return (
        <SignInStep
          callbackUrl={callbackUrl}
          accountCreated={step.accountCreated}
          onBack={onBack}
          onSignUp={() => setStep({ name: "sign-up" })}
          onForgot={() => setStep({ name: "forgot" })}
          onVerificationSent={() =>
            setStep({ name: "email-sent", purpose: "verify" })
          }
        />
      )
    case "sign-up":
      return (
        <SignUpStep
          callbackUrl={callbackUrl}
          onSignIn={signIn}
          onSignedUp={() =>
            setStep(
              verifiesEmail
                ? { name: "email-sent", purpose: "verify" }
                : { name: "sign-in", accountCreated: true },
            )
          }
        />
      )
    case "forgot":
      return (
        <ForgotStep
          onSignIn={signIn}
          onSent={() => setStep({ name: "email-sent", purpose: "reset" })}
        />
      )
    case "email-sent":
      return (
        <CheckInbox
          description={
            step.purpose === "verify"
              ? m.auth_password_verify_sent()
              : m.auth_password_reset_sent()
          }
        />
      )
  }
}

function SignInStep({
  callbackUrl,
  accountCreated,
  onBack,
  onSignUp,
  onForgot,
  onVerificationSent,
}: {
  callbackUrl: string
  accountCreated: boolean
  onBack: () => void
  onSignUp: () => void
  onForgot: () => void
  onVerificationSent: () => void
}) {
  const form = useForm<PasswordSignInForm>({
    resolver: standardSchemaResolver(PasswordSignInFormSchema),
    defaultValues: { email: "", password: "" },
  })
  const signIn = usePasswordSignInMutation()
  const busy = signIn.isPending || signIn.isSuccess
  return (
    <>
      <DialogTitle>{m.auth_password_sign_in_title()}</DialogTitle>
      <DialogDescription>
        {accountCreated
          ? m.auth_password_account_created()
          : m.auth_password_sign_in_description()}
      </DialogDescription>
      <form
        className="mt-6 grid gap-4"
        noValidate
        onSubmit={form.handleSubmit((values) =>
          signIn.mutate(
            { ...values, callbackUrl },
            {
              onSuccess: ({ verificationSent }) => {
                if (verificationSent) return onVerificationSent()
                // A document navigation, like the redirecting sign-in methods,
                // so the whole app starts again from the new session.
                window.location.assign(callbackUrl)
              },
            },
          ),
        )}
      >
        <AuthField
          control={form.control}
          name="email"
          label={m.auth_email_address()}
          type="email"
          autoComplete="email"
          error={m.auth_error_email_invalid()}
        />
        <AuthField
          control={form.control}
          name="password"
          label={m.auth_password_label()}
          type="password"
          autoComplete="current-password"
          maxLength={PASSWORD_MAX_LENGTH}
          error={m.auth_error_password_required()}
        />
        <FormError
          error={signIn.error}
          fallback={m.auth_error_sign_in_failed()}
        />
        <Button type="submit" disabled={busy}>
          {busy ? m.auth_signing_in() : m.auth_sign_in()}
        </Button>
      </form>
      <div className="mt-4 flex flex-wrap justify-between gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={onForgot}>
          {m.auth_password_forgot_action()}
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={onSignUp}>
          {m.auth_password_sign_up_action()}
        </Button>
      </div>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="mt-2 justify-self-start"
        onClick={onBack}
      >
        <ArrowLeft size={16} />
        {m.auth_password_other_methods()}
      </Button>
    </>
  )
}

function SignUpStep({
  callbackUrl,
  onSignIn,
  onSignedUp,
}: {
  callbackUrl: string
  onSignIn: () => void
  onSignedUp: () => void
}) {
  const form = useForm<PasswordSignUpForm>({
    resolver: standardSchemaResolver(PasswordSignUpFormSchema),
    defaultValues: { email: "", newPassword: "", confirmPassword: "" },
  })
  const signUp = usePasswordSignUpMutation()
  return (
    <>
      <DialogTitle>{m.auth_password_sign_up_title()}</DialogTitle>
      <DialogDescription>
        {m.auth_password_sign_up_description()}
      </DialogDescription>
      <FormProvider {...form}>
        <form
          className="mt-6 grid gap-4"
          noValidate
          onSubmit={form.handleSubmit((values) =>
            signUp.mutate(
              {
                email: values.email,
                password: values.newPassword,
                callbackUrl,
              },
              { onSuccess: onSignedUp },
            ),
          )}
        >
          <AuthField
            control={form.control}
            name="email"
            label={m.auth_email_address()}
            type="email"
            autoComplete="email"
            error={m.auth_error_email_invalid()}
          />
          <NewPasswordFields />
          <FormError
            error={signUp.error}
            fallback={m.auth_error_sign_up_failed()}
          />
          <Button type="submit" disabled={signUp.isPending}>
            {signUp.isPending
              ? m.auth_password_creating()
              : m.auth_password_sign_up_submit()}
          </Button>
        </form>
      </FormProvider>
      <BackToSignIn onClick={onSignIn} />
    </>
  )
}

function ForgotStep({
  onSignIn,
  onSent,
}: {
  onSignIn: () => void
  onSent: () => void
}) {
  const form = useForm<PasswordResetRequestForm>({
    resolver: standardSchemaResolver(PasswordResetRequestFormSchema),
    defaultValues: { email: "" },
  })
  const requestReset = useRequestPasswordResetMutation()
  return (
    <>
      <DialogTitle>{m.auth_password_forgot_title()}</DialogTitle>
      <DialogDescription>
        {m.auth_password_forgot_description()}
      </DialogDescription>
      <form
        className="mt-6 grid gap-4"
        noValidate
        onSubmit={form.handleSubmit((values) =>
          requestReset.mutate(
            {
              email: values.email,
              // Links leave the router, so they carry the locale themselves.
              redirectTo: localizeHref("/reset-password"),
            },
            { onSuccess: onSent },
          ),
        )}
      >
        <AuthField
          control={form.control}
          name="email"
          label={m.auth_email_address()}
          type="email"
          autoComplete="email"
          error={m.auth_error_email_invalid()}
        />
        <FormError
          error={requestReset.error}
          fallback={m.auth_error_reset_request_failed()}
        />
        <Button type="submit" disabled={requestReset.isPending}>
          {requestReset.isPending
            ? m.auth_sending()
            : m.auth_password_forgot_submit()}
        </Button>
      </form>
      <BackToSignIn onClick={onSignIn} />
    </>
  )
}

function BackToSignIn({ onClick }: { onClick: () => void }) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      className="mt-4 justify-self-start"
      onClick={onClick}
    >
      <ArrowLeft size={16} />
      {m.auth_password_back_to_sign_in()}
    </Button>
  )
}
