import { createServerFn } from "@tanstack/react-start"

import { serverEnv } from "../env/server"
import { readServerSession } from "./session.server"

export type { Session, User } from "./client"

export interface SocialProviderAvailability {
  google: boolean
  github: boolean
}

export interface PasswordSignInAvailability {
  enabled: boolean
  // Whether sign-up sends a verification email before the first sign-in.
  verifiesEmail: boolean
}

// One RPC for everything the client bootstrap needs; the sign-in methods are
// boot-static server config, so they ride along instead of owning a second fn.
export const getSessionContextFn = createServerFn({ method: "GET" }).handler(
  async () => ({
    session: await readServerSession(),
    passwordSignIn: {
      enabled: serverEnv.PASSWORD_SIGN_IN,
      verifiesEmail: !serverEnv.PASSWORD_SIGN_UP_SKIP_VERIFICATION,
    },
    socialProviders: {
      google: Boolean(
        serverEnv.GOOGLE_CLIENT_ID && serverEnv.GOOGLE_CLIENT_SECRET,
      ),
      github: Boolean(
        serverEnv.GITHUB_CLIENT_ID && serverEnv.GITHUB_CLIENT_SECRET,
      ),
    },
  }),
)
