import "@tanstack/react-start/server-only"

import { betterAuth } from "better-auth"
import { drizzleAdapter } from "better-auth/adapters/drizzle"
import { createAuthMiddleware, getSessionFromCtx } from "better-auth/api"
import { admin } from "better-auth/plugins/admin"
import { haveIBeenPwned } from "better-auth/plugins/haveibeenpwned"
import { magicLink } from "better-auth/plugins/magic-link"
import { tanstackStartCookies } from "better-auth/tanstack-start"

import { DEFAULT_ROLE, UserRole } from "@repo/shared"

import { db } from "../db.server"
import { mailer } from "../email/mailer.server"
import { serverEnv } from "../env/server"
import {
  baseLogger,
  getRequestLogger,
} from "../middleware/request-context.server"
import {
  enforceBanUserPolicy,
  enforceSetRolePolicy,
} from "./admin-write-policy"
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "./password"
import { AUTH_RATE_LIMIT_RULES } from "./rate-limits"

const socialProviders = {
  ...(serverEnv.GOOGLE_CLIENT_ID && serverEnv.GOOGLE_CLIENT_SECRET
    ? {
        google: {
          clientId: serverEnv.GOOGLE_CLIENT_ID,
          clientSecret: serverEnv.GOOGLE_CLIENT_SECRET,
        },
      }
    : {}),
  ...(serverEnv.GITHUB_CLIENT_ID && serverEnv.GITHUB_CLIENT_SECRET
    ? {
        github: {
          clientId: serverEnv.GITHUB_CLIENT_ID,
          clientSecret: serverEnv.GITHUB_CLIENT_SECRET,
        },
      }
    : {}),
}

const requireEmailVerification = !serverEnv.PASSWORD_SIGN_UP_SKIP_VERIFICATION

if (
  serverEnv.NODE_ENV === "production" &&
  serverEnv.PASSWORD_SIGN_IN &&
  !requireEmailVerification
) {
  baseLogger.warn(
    { passwordSignUpSkipVerification: true },
    "[auth] PASSWORD_SIGN_UP_SKIP_VERIFICATION is on in production: password sign-ups can use any email address without proving they own it",
  )
}

// Not awaited: a send that takes longer for registered addresses would reveal
// which ones exist, and a slow provider would stall the request. Failures are
// logged by user ID, never by address or link.
function sendInBackground(userId: string, send: () => Promise<void>) {
  const logger = getRequestLogger()
  void send().catch((error: unknown) => {
    logger.error({ userId, error }, "[auth.email] background send failed")
  })
}

async function sendWelcome(user: { id: string; email: string }) {
  try {
    await mailer.sendWelcome(user.email)
  } catch (error) {
    getRequestLogger().error(
      { userId: user.id, error },
      "[auth.welcome] failed",
    )
  }
}

export const auth = betterAuth({
  appName: "Webapp Starter Kit",
  secret: serverEnv.BETTER_AUTH_SECRET,
  baseURL: serverEnv.BETTER_AUTH_URL,
  database: drizzleAdapter(db, { provider: "pg" }),
  // With the flag off the reset and verification callbacks stay unset:
  // Better Auth gates those endpoints on the callbacks, not on `enabled`.
  emailAndPassword: serverEnv.PASSWORD_SIGN_IN
    ? {
        enabled: true,
        minPasswordLength: PASSWORD_MIN_LENGTH,
        maxPasswordLength: PASSWORD_MAX_LENGTH,
        requireEmailVerification,
        // Sign-up never signs in, so a registered address gets the same
        // response as a new one in both verification modes.
        autoSignIn: false,
        revokeSessionsOnPasswordReset: true,
        sendResetPassword: async ({ user, url }) =>
          sendInBackground(user.id, () =>
            mailer.sendPasswordReset(user.email, url),
          ),
        onExistingUserSignUp: async ({ user }) =>
          sendInBackground(user.id, () => mailer.sendAccountExists(user.email)),
        // The decoy for a registered address carries every field the admin
        // plugin adds, with its defaults, so it matches a real new user.
        customSyntheticUser: ({ coreFields, additionalFields, id }) => ({
          ...coreFields,
          role: DEFAULT_ROLE,
          banned: false,
          banReason: null,
          banExpires: null,
          ...additionalFields,
          id,
        }),
      }
    : { enabled: false },
  emailVerification: serverEnv.PASSWORD_SIGN_IN
    ? {
        sendOnSignIn: true,
        autoSignInAfterVerification: true,
        sendVerificationEmail: async ({ user, url }) =>
          sendInBackground(user.id, () =>
            mailer.sendEmailVerification(user.email, url),
          ),
        afterEmailVerification: sendWelcome,
      }
    : undefined,
  socialProviders,
  account: {
    accountLinking: {
      enabled: true,
      // Deliberately omit trustedProviders: bypassing provider email verification could enable account takeover.
    },
  },
  session: {
    expiresIn: 60 * 60 * 24 * 30,
    updateAge: 60 * 60 * 24,
    cookieCache: { enabled: true, maxAge: 5 * 60, strategy: "compact" },
  },
  advanced: {
    useSecureCookies: serverEnv.NODE_ENV === "production",
    cookiePrefix: "webapp",
    database: { joins: true },
    // Per-IP rate limits key on this. Railway's edge sets X-Real-IP to the
    // client address (Public Networking → Specs & Limits).
    ipAddress: { ipAddressHeaders: ["x-real-ip"] },
  },
  rateLimit: {
    enabled: true,
    storage: "database",
    window: 60,
    max: 100,
    customRules: AUTH_RATE_LIMIT_RULES,
  },
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      if (ctx.path === "/admin/set-role") {
        const session = await getSessionFromCtx(ctx)
        return {
          context: {
            body: enforceSetRolePolicy(ctx.body, session?.user.id ?? null),
          },
        }
      }
      if (ctx.path === "/admin/ban-user") {
        return { context: { body: enforceBanUserPolicy(ctx.body) } }
      }
    }),
  },
  databaseHooks: {
    user: {
      create: {
        after: async (user, ctx) => {
          // Pending password sign-ups are welcomed once they verify.
          if (ctx?.path === "/sign-up/email" && requireEmailVerification) return
          await sendWelcome(user)
        },
      },
      update: {
        after: async (user, ctx) => {
          // A magic link verifies a pending account without calling
          // afterEmailVerification. Better Auth updates the user on this path
          // only for that promotion, never for an already verified user.
          if (
            ctx?.path === "/magic-link/verify" &&
            user.emailVerified &&
            requireEmailVerification
          ) {
            await sendWelcome(user)
          }
        },
      },
    },
  },
  plugins: [
    magicLink({
      expiresIn: 10 * 60,
      sendMagicLink: ({ email, url }) => mailer.sendMagicLink(email, url),
    }),
    admin({ defaultRole: DEFAULT_ROLE, adminRoles: [UserRole.ADMIN] }),
    // Rejects passwords found in breaches on sign-up, reset, and change. Only
    // a five-character hash prefix leaves the server; the check fails closed
    // when the service is unreachable.
    haveIBeenPwned(),
    tanstackStartCookies(),
  ],
  trustedOrigins: [serverEnv.BETTER_AUTH_URL],
  // Admin plugin endpoints the app never calls: setting another user's
  // password is an account takeover, and create-user takes a role that
  // bypasses the role policy.
  disabledPaths: ["/admin/set-user-password", "/admin/create-user"],
})
