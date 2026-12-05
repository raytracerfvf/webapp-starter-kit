import { m } from "@/i18n"

import { ActionEmail } from "../components/action-email"

export interface MagicLinkEmailProps {
  url: string
}

export function MagicLinkEmail({ url }: MagicLinkEmailProps) {
  return (
    <ActionEmail
      preview={m.email_magic_preview()}
      title={m.email_magic_title()}
      body={m.email_magic_expiry()}
      action={m.email_magic_action()}
      url={url}
    />
  )
}

MagicLinkEmail.PreviewProps = {
  url: "http://localhost:3000/api/auth/magic-link/verify?token=preview",
} satisfies MagicLinkEmailProps

export default MagicLinkEmail
