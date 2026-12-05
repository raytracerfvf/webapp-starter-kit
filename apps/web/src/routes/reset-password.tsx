import { createFileRoute, notFound } from "@tanstack/react-router"

import { ResetPasswordPage } from "@/components/auth/reset-password-page"
import { ResetPasswordSearchSchema } from "@/lib/constants/search"

export const Route = createFileRoute("/reset-password")({
  validateSearch: ResetPasswordSearchSchema,
  beforeLoad: ({ context }) => {
    if (!context.auth.passwordSignIn.enabled) throw notFound()
  },
  component: function ResetPasswordRoute() {
    const { token } = Route.useSearch()
    return <ResetPasswordPage token={token} />
  },
})
