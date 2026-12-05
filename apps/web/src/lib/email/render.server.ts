import "@tanstack/react-start/server-only"

import type { ReactElement } from "react"
import { render, toPlainText } from "react-email"

export interface RenderedEmail {
  subject: string
  html: string
  text: string
}

export async function renderEmail(
  subject: string,
  element: ReactElement,
): Promise<RenderedEmail> {
  const html = await render(element)
  return { subject, html, text: toPlainText(html) }
}
