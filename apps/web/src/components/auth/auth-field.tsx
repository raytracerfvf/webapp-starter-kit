import { useId } from "react"
import {
  type Control,
  Controller,
  type FieldValues,
  type Path,
  useFormContext,
} from "react-hook-form"

import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { m } from "@/i18n"
import { authErrorMessage } from "@/lib/auth/auth-errors"
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "@/lib/auth/password"
import { cn } from "@/lib/utils/cn"

// A labelled text input bound to one form field: `error` replaces the
// optional `hint` while the field is invalid.
export function AuthField<TValues extends FieldValues>({
  control,
  name,
  label,
  type,
  autoComplete,
  minLength,
  maxLength,
  hint,
  error,
}: {
  control: Control<TValues>
  name: Path<TValues>
  label: string
  type: "email" | "password"
  autoComplete: "email" | "current-password" | "new-password"
  minLength?: number
  maxLength?: number
  hint?: string
  error: string
}) {
  const id = useId()
  const messageId = `${id}-message`
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => {
        const message = fieldState.invalid ? error : hint
        return (
          <div className="grid gap-2">
            <Label htmlFor={id}>{label}</Label>
            <Input
              {...field}
              id={id}
              type={type}
              autoComplete={autoComplete}
              minLength={minLength}
              maxLength={maxLength}
              aria-invalid={fieldState.invalid || undefined}
              aria-describedby={message ? messageId : undefined}
            />
            {message ? (
              <p
                id={messageId}
                className={cn(
                  "text-sm",
                  fieldState.invalid
                    ? "text-destructive"
                    : "text-muted-foreground",
                )}
                role={fieldState.invalid ? "alert" : undefined}
              >
                {message}
              </p>
            ) : null}
          </div>
        )
      }}
    />
  )
}

interface NewPasswordValues {
  newPassword: string
  confirmPassword: string
}

// The new-password pair shared by sign-up, reset, and change; it reads the
// surrounding <FormProvider> of a form whose schema has both fields.
export function NewPasswordFields() {
  const { control } = useFormContext<NewPasswordValues>()
  const lengthHint = m.auth_password_length_hint({
    min: PASSWORD_MIN_LENGTH,
    max: PASSWORD_MAX_LENGTH,
  })
  return (
    <>
      <AuthField
        control={control}
        name="newPassword"
        label={m.auth_password_new_label()}
        type="password"
        autoComplete="new-password"
        minLength={PASSWORD_MIN_LENGTH}
        maxLength={PASSWORD_MAX_LENGTH}
        hint={lengthHint}
        error={lengthHint}
      />
      <AuthField
        control={control}
        name="confirmPassword"
        label={m.auth_password_confirm_label()}
        type="password"
        autoComplete="new-password"
        maxLength={PASSWORD_MAX_LENGTH}
        error={m.auth_error_password_mismatch()}
      />
    </>
  )
}

export function FormError({
  error,
  fallback,
}: {
  error: Error | null
  fallback: string
}) {
  if (!error) return null
  return (
    <p className="text-sm text-destructive" role="alert">
      {authErrorMessage(error, fallback)}
    </p>
  )
}
