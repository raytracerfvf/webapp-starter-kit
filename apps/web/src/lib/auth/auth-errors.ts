import { m } from "@/i18n"

// Carries Better Auth's machine code from a rejected client call. Its own
// messages are English-only, so the UI maps known codes to localized copy.
export class AuthRequestError extends Error {
  readonly status: number
  readonly code: string | undefined

  constructor(error: { status: number; code?: string | undefined }) {
    super(error.code ?? `Auth request failed with status ${error.status}`)
    this.name = "AuthRequestError"
    this.status = error.status
    this.code = error.code
  }
}

function codeMessage(code: string | undefined) {
  switch (code) {
    case "INVALID_EMAIL_OR_PASSWORD":
      return m.auth_error_invalid_credentials()
    case "INVALID_PASSWORD":
      return m.auth_error_current_password()
    case "INVALID_TOKEN":
      return m.auth_error_invalid_link()
    case "PASSWORD_COMPROMISED":
      return m.auth_error_password_compromised()
    default:
      return undefined
  }
}

export function authErrorMessage(error: Error, fallback: string) {
  if (!(error instanceof AuthRequestError)) return fallback
  if (error.status === 429) return m.auth_error_rate_limited()
  return codeMessage(error.code) ?? fallback
}
