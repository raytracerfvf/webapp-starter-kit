import { useQuery } from "@tanstack/react-query"

import { hasPasswordQueryOptions } from "@/lib/auth/accounts-query"

export function useHasPasswordQuery() {
  return useQuery(hasPasswordQueryOptions())
}
