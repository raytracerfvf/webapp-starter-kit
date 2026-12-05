import { createFileRoute, notFound } from "@tanstack/react-router"

import { AccountPage } from "@/components/account/account-page"

export const Route = createFileRoute("/_authenticated/account")({
  // Password management is all this page holds.
  beforeLoad: ({ context }) => {
    if (!context.auth.passwordSignIn.enabled) throw notFound()
  },
  component: AccountPage,
})
