import { describe, expect, it } from "vitest"

import {
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  PasswordChangeFormSchema,
  PasswordSignInFormSchema,
} from "./password"

const ofLength = (length: number) => "x".repeat(length)

describe("password form schemas", () => {
  it("reports a mismatched confirmation on the confirmation field", () => {
    const result = PasswordChangeFormSchema.safeParse({
      currentPassword: "old",
      newPassword: ofLength(PASSWORD_MIN_LENGTH),
      confirmPassword: ofLength(PASSWORD_MIN_LENGTH + 1),
    })
    expect(result.error?.issues.map((issue) => issue.path)).toEqual([
      ["confirmPassword"],
    ])
  })

  it("keeps passwords verbatim and trims only the email", () => {
    const result = PasswordSignInFormSchema.parse({
      email: "  user@example.test ",
      password: " secret ",
    })
    expect(result).toEqual({ email: "user@example.test", password: " secret " })
    expect(
      PasswordSignInFormSchema.safeParse({
        email: "user@example.test",
        password: ofLength(PASSWORD_MAX_LENGTH + 1),
      }).success,
    ).toBe(false)
  })
})
