"use client"

import { AlertCircleIcon } from "lucide-react"
import { useId } from "react"
import type { FieldValues, Path, UseFormReturn } from "react-hook-form"

import { Alert, AlertDescription } from "@/components/ui/alert"
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field"
import { ApiError } from "@/lib/http-adapter"

interface ControlProps {
  id: string
  "aria-invalid"?: true
  "aria-describedby"?: string
}

/** A label, one control, its help text and its error, wired together for screen readers. */
export function FormField({
  label,
  description,
  error,
  children,
}: {
  label: string
  description?: React.ReactNode
  error?: string
  children: (control: ControlProps) => React.ReactNode
}) {
  const id = useId()
  const describedBy = [description && `${id}-help`, error && `${id}-error`].filter(Boolean).join(" ")
  return (
    <Field data-invalid={error ? true : undefined}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      {children({ id, "aria-invalid": error ? true : undefined, "aria-describedby": describedBy || undefined })}
      {description && <FieldDescription id={`${id}-help`}>{description}</FieldDescription>}
      <FieldError id={`${id}-error`}>{error}</FieldError>
    </Field>
  )
}

/** An error that belongs to the whole form, not to one field. */
export function FormAlert({ message }: { message?: string }) {
  return message ? (
    <Alert variant="destructive">
      <AlertCircleIcon />
      <AlertDescription>{message}</AlertDescription>
    </Alert>
  ) : null
}

/** Puts the API's field messages on their fields, and anything else above the form. */
export function showApiError<T extends FieldValues>(form: UseFormReturn<T>, error: unknown): void {
  const values = form.getValues()
  const entries = Object.entries(error instanceof ApiError ? error.fields : {})
  const known = entries.filter(([name]) => name in values)
  known.forEach(([name, message], index) => form.setError(name as Path<T>, { type: "server", message }, { shouldFocus: index === 0 }))
  if (known.length === 0 || known.length < entries.length) {
    form.setError("root", { type: "server", message: error instanceof Error ? error.message : "Server sedang bermasalah. Coba lagi." })
  }
}
