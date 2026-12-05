import { standardSchemaResolver } from "@hookform/resolvers/standard-schema"
import { FormProvider, useForm } from "react-hook-form"

import {
  AuthField,
  FormError,
  NewPasswordFields,
} from "@/components/auth/auth-field"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { m } from "@/i18n"
import {
  PASSWORD_MAX_LENGTH,
  type PasswordChangeForm,
  PasswordChangeFormSchema,
} from "@/lib/auth/password"
import { useAuth } from "@/lib/auth/use-auth"
import { useChangePasswordMutation } from "@/lib/hooks/use-auth-mutations"
import { useHasPasswordQuery } from "@/lib/hooks/use-auth-queries"
import { pageWidth } from "@/lib/ui-styles"
import { cn } from "@/lib/utils/cn"

export function AccountPage() {
  const { user } = useAuth()
  const hasPassword = useHasPasswordQuery()
  return (
    <main className={cn(pageWidth, "max-w-2xl py-16")}>
      <h1 className="t-display">{m.account_title()}</h1>
      <p className="mt-3 text-muted-foreground">{user?.email}</p>
      <section className="mt-10">
        <h2 className="font-bold">{m.account_password_title()}</h2>
        <Card className="mt-3">
          {hasPassword.isPending ? (
            <Skeleton className="h-40" />
          ) : hasPassword.data ? (
            <ChangePasswordForm />
          ) : (
            <p className="text-muted-foreground">
              {hasPassword.isError
                ? m.account_password_load_error()
                : m.account_password_none()}
            </p>
          )}
        </Card>
      </section>
    </main>
  )
}

function ChangePasswordForm() {
  const form = useForm<PasswordChangeForm>({
    resolver: standardSchemaResolver(PasswordChangeFormSchema),
    defaultValues: {
      currentPassword: "",
      newPassword: "",
      confirmPassword: "",
    },
  })
  const change = useChangePasswordMutation()
  return (
    <FormProvider {...form}>
      <form
        className="grid gap-4"
        noValidate
        onSubmit={form.handleSubmit((values) =>
          change.mutate(
            {
              currentPassword: values.currentPassword,
              newPassword: values.newPassword,
            },
            { onSuccess: () => form.reset() },
          ),
        )}
      >
        <AuthField
          control={form.control}
          name="currentPassword"
          label={m.account_password_current_label()}
          type="password"
          autoComplete="current-password"
          maxLength={PASSWORD_MAX_LENGTH}
          error={m.auth_error_password_required()}
        />
        <NewPasswordFields />
        {change.isSuccess ? (
          <p className="text-sm" role="status">
            {m.account_password_changed()}
          </p>
        ) : null}
        <FormError
          error={change.error}
          fallback={m.account_password_change_failed()}
        />
        <Button
          type="submit"
          className="justify-self-start"
          disabled={change.isPending}
        >
          {change.isPending ? m.auth_saving() : m.account_password_submit()}
        </Button>
      </form>
    </FormProvider>
  )
}
