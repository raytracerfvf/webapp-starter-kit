// @vitest-environment node
// jose signs verification tokens with Node's Uint8Array; jsdom's differs.
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"

import { DEFAULT_ROLE } from "@repo/shared"

import { ServerEnvSchema } from "../env/schema"
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "./password"
import { AUTH_RATE_LIMIT_RULES } from "./rate-limits"

// Drives the real Better Auth config through auth.handler, with the database
// swapped for Better Auth's memory adapter and the mailer recording links.
const state = vi.hoisted(() => ({
  env: {},
  tables: {} as Record<string, Record<string, unknown>[]>,
  mails: [] as { kind: string; to: string; url: string | undefined }[],
}))

vi.mock("@/lib/env/server", () => ({
  get serverEnv() {
    return state.env
  },
}))
vi.mock("@/lib/db.server", () => ({ db: {} }))
vi.mock("better-auth/adapters/drizzle", async () => {
  const { memoryAdapter } = await import("better-auth/adapters/memory")
  return { drizzleAdapter: () => memoryAdapter(state.tables) }
})
// The real plugin writes cookies through a TanStack Start request context.
vi.mock("better-auth/tanstack-start", () => ({
  tanstackStartCookies: () => ({ id: "tanstack-start-cookies" }),
}))
vi.mock("@/lib/middleware/request-context.server", () => {
  const logger = { error: vi.fn(), warn: vi.fn(), info: vi.fn() }
  return { baseLogger: logger, getRequestLogger: () => logger }
})
vi.mock("@/lib/email/mailer.server", () => {
  const record =
    (kind: string) =>
    async (to: string, url?: string): Promise<void> => {
      state.mails.push({ kind, to, url })
    }
  return {
    mailer: {
      sendMagicLink: record("magic-link"),
      sendWelcome: record("welcome"),
      sendEmailVerification: record("verify"),
      sendPasswordReset: record("reset"),
      sendAccountExists: record("account-exists"),
    },
  }
})

const ORIGIN = "http://localhost:3000"
const PASSWORD = "copper meadow signal harbor 27"

let nextIp = 0
const freshIp = () => `10.1.${Math.floor(nextIp / 250)}.${(nextIp++ % 250) + 1}`

async function loadAuth(flags: {
  PASSWORD_SIGN_IN?: "true" | "false"
  PASSWORD_SIGN_UP_SKIP_VERIFICATION?: "true" | "false"
}) {
  vi.resetModules()
  state.env = ServerEnvSchema.parse({
    DATABASE_URL: "postgres://localhost:5432/test",
    BETTER_AUTH_SECRET: "test-secret-that-is-at-least-32-characters",
    BETTER_AUTH_URL: ORIGIN,
    NODE_ENV: "test",
    ...flags,
  })
  state.tables = {
    user: [],
    session: [],
    account: [],
    verification: [],
    rateLimit: [],
  }
  state.mails = []
  const { auth } = await import("./auth.server")

  const call = async (
    path: string,
    init: { body?: unknown; cookie?: string; ip?: string } = {},
  ) => {
    const headers = new Headers({
      origin: ORIGIN,
      "x-real-ip": init.ip ?? freshIp(),
    })
    if (init.cookie) headers.set("cookie", init.cookie)
    if (init.body !== undefined) headers.set("content-type", "application/json")
    const response = await auth.handler(
      new Request(new URL(`/api/auth${path}`, ORIGIN), {
        headers,
        ...(init.body === undefined
          ? { method: "GET" }
          : { method: "POST", body: JSON.stringify(init.body) }),
      }),
    )
    const text = await response.text()
    // Disabled paths answer plain text; redirects have no body.
    const isJson = response.headers
      .get("content-type")
      ?.includes("application/json")
    const json: unknown = text && isJson ? JSON.parse(text) : null
    const cookie = response.headers
      .getSetCookie()
      .map((value) => value.split(";")[0])
      .join("; ")
    return { status: response.status, json, cookie }
  }

  const signUp = (email: string, password = PASSWORD) =>
    call("/sign-up/email", { body: { email, password, name: "" } })
  const signIn = (email: string, password = PASSWORD) =>
    call("/sign-in/email", { body: { email, password } })
  const sessionUserId = async (cookie: string) => {
    const { json } = await call("/get-session?disableCookieCache=true", {
      cookie,
    })
    return json === null ? null : (json as { user: { id: string } }).user.id
  }
  const mailsTo = (to: string, kind: string) =>
    state.mails.filter((mail) => mail.to === to && mail.kind === kind)
  const followLink = (url: string | undefined) => {
    const link = new URL(url ?? "")
    return call(`${link.pathname.replace("/api/auth", "")}${link.search}`)
  }
  // Emails go out in the background; let them settle before asserting.
  const settle = () => new Promise((resolve) => setTimeout(resolve, 0))

  return { call, signUp, signIn, sessionUserId, mailsTo, followLink, settle }
}

// An empty range response: no password is in the breach corpus.
beforeAll(() => {
  const originalFetch = globalThis.fetch
  vi.stubGlobal("fetch", (input: RequestInfo | URL, init?: RequestInit) =>
    String(input).startsWith("https://api.pwnedpasswords.com/")
      ? Promise.resolve(new Response(""))
      : originalFetch(input, init),
  )
})

afterAll(() => {
  vi.unstubAllGlobals()
})

const code = (json: unknown) => (json as { code?: string } | null)?.code

describe("password sign-in flag", () => {
  it("leaves every password endpoint disabled when off", async () => {
    const { call, signUp, signIn } = await loadAuth({})
    expect(code((await signUp("off@example.test")).json)).toBe(
      "EMAIL_PASSWORD_SIGN_UP_DISABLED",
    )
    expect(code((await signIn("off@example.test")).json)).toBe(
      "EMAIL_PASSWORD_DISABLED",
    )
    const reset = await call("/request-password-reset", {
      body: { email: "off@example.test" },
    })
    expect(code(reset.json)).toBe("RESET_PASSWORD_DISABLED")
    const verify = await call("/send-verification-email", {
      body: { email: "off@example.test" },
    })
    expect(code(verify.json)).toBe("VERIFICATION_EMAIL_NOT_ENABLED")
  })

  it("enforces the shared password bounds", async () => {
    const { signUp } = await loadAuth({ PASSWORD_SIGN_IN: "true" })
    const short = await signUp(
      "a@example.test",
      "x".repeat(PASSWORD_MIN_LENGTH - 1),
    )
    expect(code(short.json)).toBe("PASSWORD_TOO_SHORT")
    const long = await signUp(
      "b@example.test",
      "x".repeat(PASSWORD_MAX_LENGTH + 1),
    )
    expect(code(long.json)).toBe("PASSWORD_TOO_LONG")
    expect(
      (await signUp("c@example.test", "x".repeat(PASSWORD_MAX_LENGTH))).status,
    ).toBe(200)
  })
})

describe("password sign-up verification", () => {
  it("requires a verified address by default and welcomes after verifying", async () => {
    const { followLink, signUp, signIn, mailsTo, settle, sessionUserId } =
      await loadAuth({ PASSWORD_SIGN_IN: "true" })
    const email = "verify@example.test"

    const created = await signUp(email)
    expect(created.status).toBe(200)
    expect(created.cookie).toBe("")
    await settle()
    expect(mailsTo(email, "welcome")).toHaveLength(0)
    expect(mailsTo(email, "verify")).toHaveLength(1)

    const blocked = await signIn(email)
    expect(blocked.status).toBe(403)
    expect(code(blocked.json)).toBe("EMAIL_NOT_VERIFIED")

    const verified = await followLink(mailsTo(email, "verify")[0]?.url)
    expect(await sessionUserId(verified.cookie)).not.toBeNull()
    await settle()
    expect(mailsTo(email, "welcome")).toHaveLength(1)
  })

  it("signs up without verification when skipped and welcomes at once", async () => {
    const { signUp, signIn, mailsTo, settle } = await loadAuth({
      PASSWORD_SIGN_IN: "true",
      PASSWORD_SIGN_UP_SKIP_VERIFICATION: "true",
    })
    const email = "skip@example.test"

    const created = await signUp(email)
    expect(created.status).toBe(200)
    // Still no session: the response must match the one for a known address.
    expect(created.cookie).toBe("")
    await settle()
    expect(mailsTo(email, "verify")).toHaveLength(0)
    expect(mailsTo(email, "welcome")).toHaveLength(1)
    expect((await signIn(email)).status).toBe(200)
  })

  it.each([
    ["verification required", "false"],
    ["verification skipped", "true"],
  ] as const)(
    "answers a known address like a new one (%s)",
    async (_mode, skip) => {
      const { signUp, mailsTo, settle } = await loadAuth({
        PASSWORD_SIGN_IN: "true",
        PASSWORD_SIGN_UP_SKIP_VERIFICATION: skip,
      })
      const fresh = await signUp("first@example.test")
      const repeat = await signUp("first@example.test")
      expect(repeat.status).toBe(fresh.status)
      expect(repeat.cookie).toBe(fresh.cookie)

      const shape = (json: unknown) => {
        const { user, ...rest } = json as {
          user: Record<string, unknown>
        }
        return {
          rest,
          // Postgres returns unset columns as null; the memory adapter omits
          // them, so null and absent compare equal here.
          user: Object.fromEntries(
            Object.entries(user)
              .filter(([, value]) => value !== null && value !== undefined)
              .map(([key, value]) => [key, typeof value]),
          ),
        }
      }
      expect(shape(repeat.json)).toEqual(shape(fresh.json))
      expect((repeat.json as { user: { role: string } }).user.role).toBe(
        DEFAULT_ROLE,
      )
      await settle()
      expect(mailsTo("first@example.test", "account-exists")).toHaveLength(1)
    },
  )
})

describe("pre-hijack", () => {
  it.each([
    // Unverified, the squatter cannot sign in to begin with.
    ["verification required", "false", 403],
    ["verification skipped", "true", 200],
  ] as const)(
    "drops a squatter's password and welcomes the owner once after a magic link (%s)",
    async (_mode, skip, squatterStatus) => {
      const {
        call,
        followLink,
        signUp,
        signIn,
        sessionUserId,
        mailsTo,
        settle,
      } = await loadAuth({
        PASSWORD_SIGN_IN: "true",
        PASSWORD_SIGN_UP_SKIP_VERIFICATION: skip,
      })
      const email = "owner@example.test"

      await signUp(email)
      const squatter = await signIn(email)
      expect(squatter.status).toBe(squatterStatus)

      await call("/sign-in/magic-link", { body: { email } })
      const owner = await followLink(mailsTo(email, "magic-link")[0]?.url)
      expect(await sessionUserId(owner.cookie)).not.toBeNull()

      expect(code((await signIn(email)).json)).toBe("INVALID_EMAIL_OR_PASSWORD")
      expect(await sessionUserId(squatter.cookie)).toBeNull()

      // Signing in by magic link again must not welcome the owner twice.
      await call("/sign-in/magic-link", { body: { email } })
      const again = await followLink(mailsTo(email, "magic-link")[1]?.url)
      expect(await sessionUserId(again.cookie)).not.toBeNull()
      await settle()
      expect(mailsTo(email, "welcome")).toHaveLength(1)
    },
  )
})

describe("admin endpoints", () => {
  it.each(["/admin/set-user-password", "/admin/create-user"])(
    "disables %s",
    async (path) => {
      const { call } = await loadAuth({ PASSWORD_SIGN_IN: "true" })
      expect((await call(path, { body: {} })).status).toBe(404)
    },
  )
})

describe("rate limits", () => {
  const passwordPaths = [
    "/sign-in/email",
    "/sign-up/email",
    "/request-password-reset",
    "/send-verification-email",
    "/reset-password",
    "/change-password",
  ] as const

  it.each(passwordPaths)("limits %s per client IP", async (path) => {
    const { call } = await loadAuth({ PASSWORD_SIGN_IN: "true" })
    const { max } = AUTH_RATE_LIMIT_RULES[path]
    const ip = freshIp()
    const body = { email: "limit@example.test" }
    for (let attempt = 0; attempt < max; attempt++) {
      expect((await call(path, { ip, body })).status).not.toBe(429)
    }
    expect((await call(path, { ip, body })).status).toBe(429)
    expect((await call(path, { body })).status).not.toBe(429)
  })
})
