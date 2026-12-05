import { m } from "@/i18n"

import { ActionEmail } from "../components/action-email"

export interface AccountExistsEmailProps {
  url: string
}

export function AccountExistsEmail({ url }: AccountExistsEmailProps) {
  return (
    <ActionEmail
      preview={m.email_account_exists_preview()}
      title={m.email_account_exists_title()}
      body={m.email_account_exists_body()}
      action={m.email_account_exists_action()}
      url={url}
      footnote={m.email_account_exists_ignore()}
    />
  )
}

AccountExistsEmail.PreviewProps = {
  url: "http://localhost:3000/?signIn=true",
} satisfies AccountExistsEmailProps

export default AccountExistsEmail
