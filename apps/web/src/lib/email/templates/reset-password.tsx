import { m } from "@/i18n"

import { ActionEmail } from "../components/action-email"

export interface ResetPasswordEmailProps {
  url: string
}

export function ResetPasswordEmail({ url }: ResetPasswordEmailProps) {
  return (
    <ActionEmail
      preview={m.email_reset_preview()}
      title={m.email_reset_title()}
      body={m.email_reset_body()}
      action={m.email_reset_action()}
      url={url}
      footnote={m.email_reset_ignore()}
    />
  )
}

ResetPasswordEmail.PreviewProps = {
  url: "http://localhost:3000/api/auth/reset-password/preview?callbackURL=%2Freset-password",
} satisfies ResetPasswordEmailProps

export default ResetPasswordEmail
