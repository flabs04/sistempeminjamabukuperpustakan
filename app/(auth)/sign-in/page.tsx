import type { Metadata } from "next"
import { redirect } from "next/navigation"

import { AuthShell } from "@/features/auth/auth-shell"
import { SignInForm } from "@/features/auth/sign-in-form"
import { currentUser } from "@/server/session"

export const metadata: Metadata = { title: "Masuk" }

export default async function Page() {
  if (await currentUser()) {
    redirect("/dashboard")
  }
  return (
    <AuthShell>
      <SignInForm />
    </AuthShell>
  )
}
