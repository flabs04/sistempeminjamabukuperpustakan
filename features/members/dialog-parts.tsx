"use client"

import { useIsMutating } from "@tanstack/react-query"
import { useRef, useState } from "react"

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Dialog, DialogClose, DialogContent, DialogFooter } from "@/components/ui/dialog"
import { Spinner } from "@/components/ui/spinner"
import { FormAlert } from "@/features/users/form-parts"
import { useKitMutation } from "@/kit/data/hooks"

/**
 * Which dialog of a screen is open, and where focus goes afterwards. `dialog`
 * stays set while `open` turns false, so the text does not change during the
 * closing animation.
 */
export function useDialog<T extends { kind: string }>() {
  const [dialog, setDialog] = useState<T | null>(null)
  const [open, setOpen] = useState(false)
  const opener = useRef<HTMLElement | null>(null)
  return {
    dialog,
    open,
    show: (next: T, trigger: HTMLElement | null) => {
      opener.current = trigger
      setDialog(next)
      setOpen(true)
    },
    close: () => setOpen(false),
    /** The element that opened the dialog, or null when it is gone, for example with its deleted row. */
    opener: () => (opener.current?.isConnected ? opener.current : null),
  }
}

/** `form` and `confirm` are the contents of the open dialog; only one is set at a time. */
export function DialogHost({
  state,
  fallback,
  form,
  confirm,
}: {
  state: Pick<ReturnType<typeof useDialog>, "open" | "close" | "opener">
  /** Gets the focus after closing when the opener is gone. */
  fallback: React.RefObject<HTMLElement | null>
  form: React.ReactNode
  confirm: React.ReactNode
}) {
  const returnFocus = () => state.opener() ?? fallback.current
  // A dialog closed halfway through a save would hide the error, so it stays until the answer is in.
  const saving = useIsMutating() > 0
  const onOpenChange = (next: boolean) => {
    if (!next && !saving) {
      state.close()
    }
  }
  return (
    <>
      <Dialog open={state.open && !!form} onOpenChange={onOpenChange}>
        <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-md" finalFocus={returnFocus}>
          {form}
        </DialogContent>
      </Dialog>
      <AlertDialog open={state.open && !!confirm} onOpenChange={onOpenChange}>
        <AlertDialogContent finalFocus={returnFocus}>{confirm}</AlertDialogContent>
      </AlertDialog>
    </>
  )
}

export function FormFooter({ saving, submit }: { saving: boolean; submit: string }) {
  return (
    <DialogFooter>
      <DialogClose disabled={saving} render={<Button type="button" variant="outline" size="lg" />}>
        Batal
      </DialogClose>
      <Button type="submit" size="lg" disabled={saving}>
        {saving && <Spinner data-icon="inline-start" aria-hidden />}
        {submit}
      </Button>
    </DialogFooter>
  )
}

export function DeleteConfirm({
  title,
  description,
  success,
  invalidate,
  run,
  onDone,
}: {
  title: string
  description: string
  success: string
  invalidate: string[]
  run: () => Promise<void>
  onDone: () => void
}) {
  const remove = useKitMutation(run, { success: () => ({ title: success }), invalidate })
  return (
    <>
      <AlertDialogHeader>
        <AlertDialogTitle className="max-w-full break-words">{title}</AlertDialogTitle>
        <AlertDialogDescription>{description}</AlertDialogDescription>
      </AlertDialogHeader>
      <FormAlert message={remove.error?.message} />
      <AlertDialogFooter>
        <AlertDialogCancel size="lg" disabled={remove.isPending}>
          Batal
        </AlertDialogCancel>
        <AlertDialogAction size="lg" variant="destructive" disabled={remove.isPending} onClick={() => remove.mutate(undefined, { onSuccess: onDone })}>
          {remove.isPending && <Spinner data-icon="inline-start" aria-hidden />}
          Hapus
        </AlertDialogAction>
      </AlertDialogFooter>
    </>
  )
}
