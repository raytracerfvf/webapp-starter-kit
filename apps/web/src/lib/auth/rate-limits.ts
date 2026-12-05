import type { BetterAuthRateLimitOptions } from "better-auth"

// Per client IP, counted in Better Auth's database rate-limit storage so the
// limits hold across instances. The IP comes from `advanced.ipAddress` in
// auth.server.ts.

// Endpoints that check a password: enough for a few typos, too few for
// online guessing.
const PASSWORD_ATTEMPTS = { window: 60, max: 5 }
// Endpoints that send email: low enough that they cannot flood an inbox.
const EMAIL_SENDS = { window: 10 * 60, max: 3 }

export const AUTH_RATE_LIMIT_RULES = {
  "/sign-in/magic-link": { window: 60, max: 3 },
  "/magic-link/verify": { window: 60, max: 5 },
  "/sign-in/social": { window: 60, max: 10 },
  "/sign-in/email": PASSWORD_ATTEMPTS,
  "/reset-password": PASSWORD_ATTEMPTS,
  "/change-password": PASSWORD_ATTEMPTS,
  "/sign-up/email": EMAIL_SENDS,
  "/request-password-reset": EMAIL_SENDS,
  "/send-verification-email": EMAIL_SENDS,
} satisfies BetterAuthRateLimitOptions["customRules"]
