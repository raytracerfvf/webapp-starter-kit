import { standardSchemaResolver } from "@hookform/resolvers/standard-schema"
import { Link } from "@tanstack/react-router"
import { FormProvider, useForm } from "react-hook-form"

import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { m } from "@/i18n"
import {
  type PasswordResetForm,
  PasswordResetFormSchema,
} from "@/lib/auth/password"
import { useResetPasswordMutation } from "@/lib/hooks/use-auth-mutations"
import { pageWidth } from "@/lib/ui-styles"
import { cn } from "@/lib/utils/cn"

import { FormError, NewPasswordFields } from "./auth-field"

export function ResetPasswordPage({ token }: { token: string | undefined }) {
  return (
    <main className={cn(pageWidth, "max-w-md py-16")}>
      <h1 className="t-display">{m.auth_reset_title()}</h1>
      <Card className="mt-8">
        {token ? <ResetPasswordForm token={token} /> : <InvalidLink />}
      </Card>
    </main>
  )
}

function ResetPasswordForm({ token }: { token: string }) {
  const form = useForm<PasswordResetForm>({
    resolver: standardSchemaResolver(PasswordResetFormSchema),
    defaultValues: { newPassword: "", confirmPassword: "" },
  })
  const reset = useResetPasswordMutation()
  if (reset.isSuccess) {
    return (
      <div className="grid gap-4">
        <p role="status">{m.auth_reset_done()}</p>
        <SignInLink />
      </div>
    )
  }
  return (
    <FormProvider {...form}>
      <form
        className="grid gap-4"
        noValidate
        onSubmit={form.handleSubmit((values) =>
          reset.mutate({ token, newPassword: values.newPassword }),
        )}
      >
        <p className="text-sm text-muted-foreground">
          {m.auth_reset_description()}
        </p>
        <NewPasswordFields />
        <FormError error={reset.error} fallback={m.auth_error_reset_failed()} />
        <Button type="submit" disabled={reset.isPending}>
          {reset.isPending ? m.auth_saving() : m.auth_reset_submit()}
        </Button>
      </form>
    </FormProvider>
  )
}

function InvalidLink() {
  return (
    <div className="grid gap-4">
      <p role="alert">{m.auth_error_invalid_link()}</p>
      <SignInLink />
    </div>
  )
}

function SignInLink() {
  return (
    <Button asChild variant="secondary" className="justify-self-start">
      <Link to="/" search={{ signIn: true }}>
        {m.auth_sign_in()}
      </Link>
    </Button>
  )
}
