"use client"

import ErrorPage from "./error"
import "./globals.css"

/** Replaces the root layout when the layout itself fails, so it brings its own html, body and styles. */
export default function GlobalError(props: { error: unknown; retry: () => void }) {
  return (
    <html lang="id" className="font-sans antialiased">
      <body>
        <title>Halaman gagal dimuat</title>
        <ErrorPage {...props} />
      </body>
    </html>
  )
}
