import { queryOptions } from "@tanstack/react-query"

import { AuthRequestError } from "./auth-errors"
import { authClient } from "./client"

export const accountKeys = { all: ["auth", "accounts"] as const }

export function hasPasswordQueryOptions() {
  return queryOptions({
    queryKey: accountKeys.all,
    queryFn: async () => {
      const { data, error } = await authClient.listAccounts()
      if (error) throw new AuthRequestError(error)
      return data.some((account) => account.providerId === "credential")
    },
  })
}
