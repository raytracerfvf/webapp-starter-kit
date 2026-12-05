import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useRouter } from "@tanstack/react-router"

import { AuthRequestError } from "@/lib/auth/auth-errors"
import { authClient } from "@/lib/auth/client"
import { resetClientSession } from "@/lib/auth/reset-client-session"
import { clearAllNoteDrafts } from "@/lib/store/draft-ownership"

export type SocialProvider = "google" | "github"

export type SignInInput =
  | { method: "magicLink"; email: string; callbackUrl: string }
  | { method: "social"; provider: SocialProvider; callbackUrl: string }

// One mutation for one user action: the two transports are exclusive, so a
// single pending/error state is the correct model for every caller.
export function useSignInMutation() {
  return useMutation({
    mutationFn: async (input: SignInInput) => {
      const result =
        input.method === "magicLink"
          ? await authClient.signIn.magicLink({
              email: input.email,
              callbackURL: input.callbackUrl,
            })
          : await authClient.signIn.social({
              provider: input.provider,
              callbackURL: input.callbackUrl,
            })
      if (result.error) throw new Error("sign-in rejected")
    },
  })
}

export function useSignOutMutation() {
  const queryClient = useQueryClient()
  const router = useRouter()
  return useMutation({
    mutationFn: async () => {
      const result = await authClient.signOut()
      if (result.error) throw new Error("sign-out rejected")
    },
    onSuccess: () => {
      // Only an explicit sign-out clears drafts; session-expiry recovery keeps
      // them, since the same person is still at the keyboard.
      if (typeof window !== "undefined") clearAllNoteDrafts(window.localStorage)
      return resetClientSession(queryClient, () => router.invalidate())
    },
  })
}

// Password sign-in sets the session cookie in place; the caller follows it
// with a full navigation, like the redirecting sign-in methods.
export function usePasswordSignInMutation() {
  return useMutation({
    mutationFn: async (input: {
      email: string
      password: string
      callbackUrl: string
    }) => {
      const result = await authClient.signIn.email({
        email: input.email,
        password: input.password,
        // Where the verification link lands if the address is still unproven.
        callbackURL: input.callbackUrl,
      })
      // A correct password for an unproven address is not a failure: Better
      // Auth has just re-sent the verification link (sendOnSignIn).
      if (result.error?.code === "EMAIL_NOT_VERIFIED") {
        return { verificationSent: true }
      }
      if (result.error) throw new AuthRequestError(result.error)
      return { verificationSent: false }
    },
  })
}

export function usePasswordSignUpMutation() {
  return useMutation({
    mutationFn: async (input: {
      email: string
      password: string
      callbackUrl: string
    }) => {
      const result = await authClient.signUp.email({
        email: input.email,
        password: input.password,
        // Magic-link and OAuth accounts start without a name too.
        name: "",
        callbackURL: input.callbackUrl,
      })
      if (result.error) throw new AuthRequestError(result.error)
    },
  })
}

export function useRequestPasswordResetMutation() {
  return useMutation({
    mutationFn: async (input: { email: string; redirectTo: string }) => {
      const result = await authClient.requestPasswordReset(input)
      if (result.error) throw new AuthRequestError(result.error)
    },
  })
}

export function useResetPasswordMutation() {
  return useMutation({
    mutationFn: async (input: { token: string; newPassword: string }) => {
      const result = await authClient.resetPassword(input)
      if (result.error) throw new AuthRequestError(result.error)
    },
  })
}

export function useChangePasswordMutation() {
  return useMutation({
    mutationFn: async (input: {
      currentPassword: string
      newPassword: string
    }) => {
      const result = await authClient.changePassword({
        ...input,
        // A changed password should end every session that knew the old one.
        revokeOtherSessions: true,
      })
      if (result.error) throw new AuthRequestError(result.error)
    },
  })
}
