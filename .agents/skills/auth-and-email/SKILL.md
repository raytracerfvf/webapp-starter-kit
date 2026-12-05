---
name: auth-and-email
description: Configure and review Better Auth, OAuth providers, magic links, sessions, credentials, and transactional email with React Email, Resend, and EMAIL_MODE. Use before changing apps/web/src/lib/auth/**, apps/web/src/lib/email/**, or authentication and email environment variables.
user-invocable: false
---

# Authentication and email

## Architecture

- Better Auth owns sessions, accounts, verification, and provider callbacks; Drizzle and PostgreSQL own durable
  auth data through the generated schema; server functions and operations own authorization.
- React Query owns client session and user reads where caching helps. Successful sign-out and confirmed session
  loss clear the Query cache, then invalidate the router so root auth context is rebuilt: the sign-out mutation
  hook does it for sign-out, the `MutationCache` 401 handler in `router.tsx` for session loss. Impersonation
  start/stop instead does a full page load. Components own navigation and other UI effects.
- React Email renders templates; `apps/web/src/lib/email/mailer.server.ts` selects log, provider, or disabled
  mode.

## Generated schema

Generate Better Auth's Drizzle schema (`packages/shared/src/db/schema/auth.gen.ts`) with the `auth` CLI at the
`better-auth` version pinned in `apps/web/package.json`, and never hand-edit it
*(enforced: write-guard hook)*. The CLI cannot load the runtime config, so it reads
`apps/web/auth-cli.config.ts` — keep that mirror's plugins and schema-affecting options in sync with
`auth.server.ts`. Generate and review a Drizzle migration after each regeneration.

```bash
pnpm dotenv -e .env -- pnpm dlx auth@<pinned version> generate \
  --config apps/web/auth-cli.config.ts --output packages/shared/src/db/schema/auth.gen.ts --yes
```

Extend application-owned profile and preference data in separate tables.

The CLI emits naive `timestamp` columns — a deliberate trade, since keeping the file regenerable beats forking
it for `timestamptz`, and app and DB both run UTC. Application-owned tables use `timestamptz`.

## Roles and admin access

- Roles are comma-separated text on `user.role`. The role model lives in
  `packages/shared/src/domain/admin/types.ts`: read through `hasRole`/`hasAdminRole`, write through
  `normalizeRoles`/`serializeRoles`, and pass `defaultRole`/`adminRoles` to `admin()` from the same constants.
- `requireAdminMiddleware` guards admin-only server functions; the `/admin` route redirect is UX only.
- App-defined admin server functions are read-only. Role, ban, and impersonation writes call Better Auth's
  own `/api/auth` admin endpoints. `hooks.before` in `auth.server.ts` applies `lib/auth/admin-write-policy.ts`
  to `/admin/set-role` and `/admin/ban-user` only; unban and impersonation rely on the plugin's own checks.
  Disabled UI controls mirror the policy but are not the enforcement.
- `disabledPaths` turns off `/admin/set-user-password` (an admin-set password would let an admin sign in as the
  user) and `/admin/create-user` (it takes a role outside the policy). Other plugin admin endpoints
  (`update-user`, which also accepts `role`, and `remove-user`) bypass the policy; guard or disable any that can
  perform a policed write.
- Blocking is the plugin's ban: it revokes sessions and blocks every sign-in method until lifted. Role and
  ban revocations lag already-issued cookies by up to the 5-minute cookie cache.
- Bootstrap or recover an admin with `pnpm admin:promote <email>` after the target signs in once; the local
  seed user is an admin already.

## Security invariants

- Rate limits use database storage so they hold across instances and count per client IP from `X-Real-IP`
  (see the deployment skill). Per-path rules live in `lib/auth/rate-limits.ts`; magic-link sign-in is 3/60s and
  password sign-in 5/60s — relevant when testing sign-in repeatedly.
- Do not enable account linking without provider-verified identity and an explicit trusted-provider list.
- `POST /api/internal/auth-cleanup` requires `AUTH_CLEANUP_SECRET` in `x-cleanup-secret`, compared in constant
  time. Internal endpoints are never called from client code.

## Password sign-in

Off unless `PASSWORD_SIGN_IN=true`, a runtime flag read at startup. The session context exposes
`passwordSignIn` (enabled, and whether sign-up verifies email) the way it exposes `socialProviders`; the sign-in
dialog, the header's Account link, `/account`, and `/reset-password` follow it. With the flag off the reset and
verification callbacks stay unset, because Better Auth gates those endpoints on the callbacks, not on `enabled`.

- Length bounds are `PASSWORD_MIN_LENGTH`/`PASSWORD_MAX_LENGTH` in `lib/auth/password.ts` (15–128, NIST SP
  800-63B-4), shared by the Better Auth config, the form schemas, and input attributes. The `haveIBeenPwned`
  plugin rejects breached passwords; it sends only a hash prefix and fails closed when the service is down.
- Sign-up verifies the address unless `PASSWORD_SIGN_UP_SKIP_VERIFICATION=true` (production logs a startup
  warning). Unverified sign-in re-sends the link; verifying signs in. The welcome email waits until the address
  is verified, by the link or by a magic-link sign-in.
- Responses do not reveal registered addresses: sign-up never signs in (`autoSignIn: false`), a known address
  gets a synthetic user shaped like a real one (`customSyntheticUser` must carry every admin-plugin field) plus
  an "account exists" email, and reset requests always succeed. Reset, verification, and account-exists emails
  send in the background so timing does not differ either; failures log the user ID only.
- A magic-link sign-in to an unverified password account removes its credential and sessions (Better Auth's
  pre-hijack defence), so a squatter's password stops working. OAuth does not do this; it relies on account
  linking requiring a provider-verified email.
- Reset revokes every session; change-password revokes the others. Both lag already-issued cookies by up to the
  5-minute cookie cache. Change-password is shown only to users with a `credential` account; OAuth-only and
  magic-link-only users set a password through the reset flow.

## OAuth providers

Google uses `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET`, GitHub uses `GITHUB_CLIENT_ID`/`GITHUB_CLIENT_SECRET`.
A provider is disabled when both values are absent, and startup fails when only one of a pair is present.
Callback URLs are `<BETTER_AUTH_URL>/api/auth/callback/{google,github}`.

`BETTER_AUTH_URL` equals the public origin exactly, including scheme and port. Use a separate OAuth application
per environment. `pnpm dev:lan` and `pnpm dev:tailnet` replace it with their remote origin, so OAuth there needs
that origin's callback registered too (see the tanstack-start skill).

## Email boundary

Three explicit modes: `log` (local delivery sink), `resend` (deployed delivery, requires `RESEND_API_KEY`), and
`disabled` (intentional no-send with a clear operational log).

- `log` writes a credential-bearing sign-in link to the request logger. Treat it as a credential: keep it out
  of shared and production logging.
- Render HTML and text from the same typed template props.
- The mailer validates every link against `BETTER_AUTH_URL` before placing it in email; keep that check.
- The sender is hardcoded in `mailer.server.ts` to Resend's onboarding address — replace it with an
  environment-specific sender and verified domain (SPF, DKIM, DMARC) before production sending.

## Live credentials

Keep code and configuration work local. Before creating, rotating, or revoking deployed credentials, or sending
live email, confirm the provider account, environment, and target address with the user. Staging and
production keys never go in the repository `.env`.

## Required checks

- Magic-link issue, expiry, reuse rejection, sign-in, and sign-out.
- With password sign-in on: sign-up, verification, reset, and change; with it off, the endpoints reject.
  `lib/auth/auth.server.test.ts` drives the real config through `auth.handler` on the memory adapter.
- Sign-out clears cached server data, awaits router auth-context rebuilding, and preserves the cache on failure.
- Correct origins and callbacks for the environment.
- Unauthorized direct server-function calls fail; cross-user and cross-tenant access fails.
- Provider errors and email failures reveal no secrets or addresses in client messages or log structure.
- HTML and text templates render. Verify live delivery with a designated test address only when explicitly
  authorized.

Refs: `apps/web/src/lib/auth/` · `apps/web/src/lib/email/`.
