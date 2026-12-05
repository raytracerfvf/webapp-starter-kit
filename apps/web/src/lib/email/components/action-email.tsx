import { Button, Text } from "@react-email/components"
import type { ReactNode } from "react"

import { EmailLayout } from "./email-layout"

// One call to action with its URL repeated as text, for clients that strip
// buttons and for readers who check where a link goes before opening it.
export function ActionEmail({
  preview,
  title,
  body,
  action,
  url,
  footnote,
}: {
  preview: string
  title: string
  body: ReactNode
  action: string
  url: string
  footnote?: string
}) {
  return (
    <EmailLayout preview={preview} title={title}>
      <Text>{body}</Text>
      <Button
        href={url}
        style={{
          backgroundColor: "#315ee7",
          borderRadius: "8px",
          color: "white",
          display: "inline-block",
          fontWeight: 700,
          marginTop: "16px",
          padding: "12px 20px",
          textDecoration: "none",
        }}
      >
        {action}
      </Button>
      <Text
        style={{
          color: "#697386",
          fontSize: "12px",
          marginTop: "24px",
          wordBreak: "break-all",
        }}
      >
        {url}
      </Text>
      {footnote ? (
        <Text style={{ color: "#697386", fontSize: "12px" }}>{footnote}</Text>
      ) : null}
    </EmailLayout>
  )
}
