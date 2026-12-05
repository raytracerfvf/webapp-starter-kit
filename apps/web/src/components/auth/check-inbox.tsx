import { DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { m } from "@/i18n"

export function CheckInbox({ description }: { description: string }) {
  return (
    <>
      <DialogTitle>{m.auth_check_inbox()}</DialogTitle>
      <DialogDescription>{description}</DialogDescription>
      <p className="mt-6 rounded-md bg-muted p-4 text-sm">
        {m.auth_close_after_opening()}
      </p>
    </>
  )
}
