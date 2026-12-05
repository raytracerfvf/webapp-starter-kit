import { m } from "@/i18n"

import { ActionEmail } from "../components/action-email"

export interface VerifyEmailEmailProps {
  url: string
}

export function VerifyEmailEmail({ url }: VerifyEmailEmailProps) {
  return (
    <ActionEmail
      preview={m.email_verify_preview()}
      title={m.email_verify_title()}
      body={m.email_verify_body()}
      action={m.email_verify_action()}
      url={url}
      footnote={m.email_verify_ignore()}
    />
  )
}

VerifyEmailEmail.PreviewProps = {
  url: "http://localhost:3000/api/auth/verify-email?token=preview&callbackURL=%2Fnotes",
} satisfies VerifyEmailEmailProps

export default VerifyEmailEmail
