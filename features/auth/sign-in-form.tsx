"use client"

import { AlertCircleIcon } from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useState } from "react"

import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import { authClient } from "@/lib/auth-client"

import { AuthHeader } from "./auth-shell"
import { PasswordInput } from "./password-input"
import { emailError, signInErrorMessage } from "./validate"

type Errors = { email?: string; password?: string }

export function SignInForm() {
  const router = useRouter()
  const [errors, setErrors] = useState<Errors>({})
  const [formError, setFormError] = useState<string>()
  const [pending, setPending] = useState(false)

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    // Read from the form, not state: a browser may autofill the fields before React is ready.
    const data = new FormData(form)
    const email = String(data.get("email") ?? "").trim()
    const password = String(data.get("password") ?? "")
    const found: Errors = { email: emailError(email), password: password ? undefined : "Masukkan kata sandi Anda." }
    setErrors(found)
    setFormError(undefined)
    if (found.email || found.password) {
      form.querySelector<HTMLElement>(found.email ? "#sign-in-email" : "#sign-in-password")?.focus()
      return
    }
    setPending(true)
    // The client throws when the server cannot be reached; an error without a status means the same.
    const { error } = await authClient.signIn.email({ email, password }).catch(() => ({ error: {} }))
    if (error) {
      setFormError(signInErrorMessage(error))
      setPending(false)
      form.querySelector<HTMLElement>("#sign-in-password")?.focus()
      return
    }
    router.replace("/dashboard")
    router.refresh()
  }

  return (
    <>
      <AuthHeader title="Masuk" description="Khusus petugas perpustakaan. Akun dibuat oleh admin." />
      {/* method="post" keeps the password out of the URL if the form is sent before React is ready. */}
      <form noValidate method="post" onSubmit={onSubmit}>
        <FieldGroup>
          {formError && (
            <Alert variant="destructive">
              <AlertCircleIcon />
              <AlertDescription>{formError}</AlertDescription>
            </Alert>
          )}
          <Field data-invalid={!!errors.email || undefined}>
            <FieldLabel htmlFor="sign-in-email">Email</FieldLabel>
            <Input
              id="sign-in-email"
              name="email"
              type="email"
              inputMode="email"
              autoComplete="username"
              autoFocus
              className="h-11 sm:h-9"
              onChange={() => setErrors((current) => ({ ...current, email: undefined }))}
              aria-invalid={!!errors.email || undefined}
              aria-describedby={errors.email ? "sign-in-email-error" : undefined}
            />
            <FieldError id="sign-in-email-error">{errors.email}</FieldError>
          </Field>
          <Field data-invalid={!!errors.password || undefined}>
            <FieldLabel htmlFor="sign-in-password">Kata sandi</FieldLabel>
            <PasswordInput
              id="sign-in-password"
              name="password"
              autoComplete="current-password"
              onChange={() => setErrors((current) => ({ ...current, password: undefined }))}
              aria-invalid={!!errors.password || undefined}
              aria-describedby={errors.password ? "sign-in-password-error" : undefined}
            />
            <FieldError id="sign-in-password-error">{errors.password}</FieldError>
          </Field>
          <Button type="submit" size="lg" className="h-11 w-full sm:h-9" disabled={pending}>
            {pending && <Spinner data-icon="inline-start" />}
            {pending ? "Sedang masuk" : "Masuk"}
          </Button>
        </FieldGroup>
      </form>
      <Link
        href="/forgot-password"
        className="mx-auto mt-3 flex min-h-11 w-fit items-center rounded-md px-2 text-sm text-muted-foreground underline-offset-4 outline-none hover:text-foreground hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        Lupa kata sandi?
      </Link>
    </>
  )
}
