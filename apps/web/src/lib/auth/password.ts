import { z } from "zod"

// NIST SP 800-63B-4: a password used as the only factor is at least 15
// characters, and verifiers accept at least 64. Shared by the Better Auth
// config, the form schemas below, and native input attributes.
export const PASSWORD_MIN_LENGTH = 15
export const PASSWORD_MAX_LENGTH = 128

const EmailSchema = z.string().trim().pipe(z.email())
// Never trimmed or normalized: every character of a password counts.
const CurrentPasswordSchema = z.string().min(1).max(PASSWORD_MAX_LENGTH)
const NewPasswordSchema = z
  .string()
  .min(PASSWORD_MIN_LENGTH)
  .max(PASSWORD_MAX_LENGTH)

export const PasswordSignInFormSchema = z.object({
  email: EmailSchema,
  password: CurrentPasswordSchema,
})
export type PasswordSignInForm = z.infer<typeof PasswordSignInFormSchema>

export const PasswordSignUpFormSchema = z
  .object({
    email: EmailSchema,
    newPassword: NewPasswordSchema,
    confirmPassword: z.string(),
  })
  .refine((value) => value.newPassword === value.confirmPassword, {
    path: ["confirmPassword"],
  })
export type PasswordSignUpForm = z.infer<typeof PasswordSignUpFormSchema>

export const PasswordResetRequestFormSchema = z.object({ email: EmailSchema })
export type PasswordResetRequestForm = z.infer<
  typeof PasswordResetRequestFormSchema
>

export const PasswordResetFormSchema = z
  .object({ newPassword: NewPasswordSchema, confirmPassword: z.string() })
  .refine((value) => value.newPassword === value.confirmPassword, {
    path: ["confirmPassword"],
  })
export type PasswordResetForm = z.infer<typeof PasswordResetFormSchema>

export const PasswordChangeFormSchema = z
  .object({
    currentPassword: CurrentPasswordSchema,
    newPassword: NewPasswordSchema,
    confirmPassword: z.string(),
  })
  .refine((value) => value.newPassword === value.confirmPassword, {
    path: ["confirmPassword"],
  })
export type PasswordChangeForm = z.infer<typeof PasswordChangeFormSchema>
