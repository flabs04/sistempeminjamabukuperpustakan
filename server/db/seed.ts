import { db } from "."
import { librarySettings, memberType, messageTemplate, waStatus } from "./schema"

/** First-run data. Safe to run again: existing rows are never changed. */
async function main() {
  await db().transaction(async (tx) => {
    await tx.insert(librarySettings).values({ name: "Perpustakaan" }).onConflictDoNothing()
    await tx.insert(waStatus).values({}).onConflictDoNothing()
    // Only into an empty table: a renamed or deleted type must not come back on the next deploy.
    if ((await tx.$count(memberType)) === 0) {
      await tx.insert(memberType).values([
        { name: "Siswa/Mahasiswa", loanLimit: 3, loanDays: 7, maxRenewals: 1, dailyFine: 500 },
        { name: "Guru/Dosen/Staf", loanLimit: 5, loanDays: 14, maxRenewals: 2, dailyFine: 500 },
      ])
    }
    await tx
      .insert(messageTemplate)
      .values([
        {
          key: "loan_due_soon",
          body: 'Halo {nama}, buku "{judul}" jatuh tempo {tanggal}. Balas PERPANJANG {kode} untuk memperpanjang, atau STOP untuk berhenti menerima pesan ini.',
        },
        { key: "loan_overdue", body: 'Halo {nama}, buku "{judul}" sudah lewat jatuh tempo sejak {tanggal}. Mohon dikembalikan ke {perpustakaan}.' },
        { key: "reservation_ready", body: 'Halo {nama}, buku pesananmu "{judul}" sudah siap. Ambil sebelum {tanggal}.' },
      ])
      .onConflictDoNothing()
  })
  await db().$client.end()
  console.log("Seed data ready.")
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
