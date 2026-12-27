"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { CalendarOffIcon, InfoIcon, PencilIcon, PlusIcon, ScaleIcon, Trash2Icon, UsersIcon } from "lucide-react"
import { useRef, useState } from "react"
import { Controller, useForm } from "react-hook-form"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { DeleteConfirm, DialogHost, FormFooter, useDialog } from "@/features/members/dialog-parts"
import { FormAlert, FormField, showApiError } from "@/features/users/form-parts"
import { formatDay } from "@/features/users/user-parts"
import { DataTable, type DataColumn } from "@/kit/data-table/data-table"
import { DataTablePagination } from "@/kit/data-table/pagination"
import { useKitMutation, useList } from "@/kit/data/hooks"
import { SettingsCard } from "@/kit/settings/section"
import { EmptyState, ErrorState } from "@/kit/ui-patterns/query-state"
import { adapter, type Resources } from "@/lib/data"
import { formatRupiah } from "@/lib/format"
import { request } from "@/lib/http-adapter"
import { holidaySchema, librarySettingsSchema, memberTypeSchema, type Holiday, type LibrarySettings, type MemberType, type MemberTypeInput } from "@/lib/schemas/members"

import { numberMessages, RupiahPreview, SaveButton, saveSettings, wholeNumber, WithSettings } from "./settings-form"

type RulesDialog = { kind: "type"; type?: MemberType } | { kind: "delete-type"; type: MemberType } | { kind: "holiday" } | { kind: "delete-holiday"; holiday: Holiday }
type Dialogs = ReturnType<typeof useDialog<RulesDialog>>

const WEEKDAYS = [
  [1, "Senin"],
  [2, "Selasa"],
  [3, "Rabu"],
  [4, "Kamis"],
  [5, "Jumat"],
  [6, "Sabtu"],
  [0, "Minggu"],
] as const

function TypeForm({ type, onDone }: { type?: MemberType; onDone: () => void }) {
  const form = useForm({
    resolver: zodResolver(memberTypeSchema, numberMessages),
    defaultValues: {
      name: type?.name ?? "",
      loanLimit: type?.loanLimit ?? 3,
      loanDays: type?.loanDays ?? 7,
      maxRenewals: type?.maxRenewals ?? 1,
      dailyFine: type?.dailyFine ?? 500,
      maxFine: type?.maxFine ?? null,
    },
  })
  const { errors, isSubmitting } = form.formState
  const save = useKitMutation(
    (input: MemberTypeInput) => (type ? request<MemberType>(`/api/member-types/${type.id}`, "PATCH", input) : request<MemberType>("/api/member-types", "POST", input)),
    // Members show the name of their type.
    { success: (saved) => ({ title: type ? `Aturan ${saved.name} diperbarui` : `${saved.name} ditambahkan` }), invalidate: ["member-types", "members"] }
  )
  const submit = form.handleSubmit(async (input) => {
    try {
      await save.mutateAsync(input)
      onDone()
    } catch (error) {
      showApiError(form, error)
    }
  })
  const numbers = [
    { name: "loanLimit", label: "Maksimal buku", description: "Jumlah buku yang boleh dipinjam bersamaan." },
    { name: "loanDays", label: "Lama pinjam (hari)", description: undefined },
    { name: "maxRenewals", label: "Maksimal perpanjangan", description: "Isi 0 bila tidak boleh diperpanjang." },
  ] as const

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-4">
      <DialogHeader>
        <DialogTitle className="pe-8 leading-snug break-words">{type ? `Ubah ${type.name}` : "Tambah jenis anggota"}</DialogTitle>
        <DialogDescription>Berlaku untuk pinjaman baru. Jatuh tempo dan tarif denda pinjaman yang sedang berjalan tidak berubah.</DialogDescription>
      </DialogHeader>
      <FormAlert message={errors.root?.message} />
      <FieldGroup className="gap-4">
        <FormField label="Nama" error={errors.name?.message}>
          {(control) => <Input {...control} {...form.register("name")} className="h-9" autoComplete="off" maxLength={100} />}
        </FormField>
        {numbers.map(({ name, label, description }) => (
          <FormField key={name} label={label} description={description} error={errors[name]?.message}>
            {(control) => <Input {...control} {...form.register(name, wholeNumber)} className="h-9" inputMode="numeric" autoComplete="off" />}
          </FormField>
        ))}
        <FormField
          label="Denda per hari (Rp)"
          error={errors.dailyFine?.message}
          description={<RupiahPreview control={form.control} name="dailyFine" empty="Isi 0 bila tanpa denda." />}
        >
          {(control) => <Input {...control} {...form.register("dailyFine", wholeNumber)} className="h-9" inputMode="numeric" autoComplete="off" />}
        </FormField>
        <FormField
          label="Denda maksimal per buku (Rp, opsional)"
          error={errors.maxFine?.message}
          description={<RupiahPreview control={form.control} name="maxFine" empty="Kosongkan bila tanpa batas." />}
        >
          {(control) => <Input {...control} {...form.register("maxFine", wholeNumber)} className="h-9" inputMode="numeric" autoComplete="off" />}
        </FormField>
      </FieldGroup>
      <FormFooter saving={isSubmitting} submit={type ? "Simpan perubahan" : "Tambah jenis"} />
    </form>
  )
}

function HolidayForm({ onDone }: { onDone: () => void }) {
  const form = useForm({ resolver: zodResolver(holidaySchema), defaultValues: { date: "", name: "" } })
  const { errors, isSubmitting } = form.formState
  const create = useKitMutation((input: { date: string; name: string }) => adapter.create("holidays", input), {
    success: (saved) => ({ title: `${saved.name} ditambahkan`, description: `Perpustakaan tutup ${formatDay(saved.date)}.` }),
    invalidate: ["holidays"],
  })
  const submit = form.handleSubmit(async (input) => {
    try {
      await create.mutateAsync(input)
      onDone()
    } catch (error) {
      showApiError(form, error)
    }
  })
  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-4">
      <DialogHeader>
        <DialogTitle>Tambah hari libur</DialogTitle>
        <DialogDescription>Jatuh tempo pinjaman baru tidak akan jatuh di tanggal ini.</DialogDescription>
      </DialogHeader>
      <FormAlert message={errors.root?.message} />
      <FieldGroup className="gap-4">
        <FormField label="Tanggal" error={errors.date?.message}>
          {(control) => <Input {...control} {...form.register("date")} className="h-9" type="date" />}
        </FormField>
        <FormField label="Nama" error={errors.name?.message}>
          {(control) => <Input {...control} {...form.register("name")} className="h-9" autoComplete="off" maxLength={100} placeholder="Misalnya: Tahun Baru" />}
        </FormField>
      </FieldGroup>
      <FormFooter saving={isSubmitting} submit="Tambah hari libur" />
    </form>
  )
}

const generalSchema = librarySettingsSchema.pick({ closedWeekdays: true, maxUnpaidFine: true, holdDays: true })

function GeneralForm({ settings: { closedWeekdays, maxUnpaidFine, holdDays } }: { settings: LibrarySettings }) {
  const form = useForm({ resolver: zodResolver(generalSchema, numberMessages), defaultValues: { closedWeekdays, maxUnpaidFine, holdDays } })
  const { errors, isSubmitting } = form.formState
  const save = useKitMutation(saveSettings, { success: () => ({ title: "Aturan umum diperbarui" }), invalidate: ["settings"] })
  const submit = form.handleSubmit(async (input) => {
    try {
      await save.mutateAsync(input)
    } catch (error) {
      showApiError(form, error)
    }
  })
  return (
    <form noValidate onSubmit={submit} className="flex max-w-md flex-col gap-4">
      <FormAlert message={errors.root?.message} />
      <FieldGroup className="gap-4">
        <Controller
          control={form.control}
          name="closedWeekdays"
          render={({ field }) => (
            <FieldSet className="gap-2" aria-describedby="closed-help closed-error">
              <FieldLegend variant="label">Hari tutup setiap minggu</FieldLegend>
              <div className="grid grid-cols-2 gap-x-4 sm:grid-cols-3">
                {WEEKDAYS.map(([day, label]) => (
                  <Field key={day} orientation="horizontal" className="min-h-11">
                    <Checkbox
                      id={`closed-${day}`}
                      checked={field.value.includes(day)}
                      onCheckedChange={(checked) => field.onChange(checked ? [...field.value, day].sort() : field.value.filter((entry) => entry !== day))}
                    />
                    <FieldLabel htmlFor={`closed-${day}`}>{label}</FieldLabel>
                  </Field>
                ))}
              </div>
              <FieldDescription id="closed-help">Hari tutup tidak dihitung sebagai hari telat.</FieldDescription>
              <FieldError id="closed-error">{errors.closedWeekdays?.message}</FieldError>
            </FieldSet>
          )}
        />
        <FormField
          label="Batas denda belum dibayar (Rp)"
          error={errors.maxUnpaidFine?.message}
          description={
            <>
              <RupiahPreview control={form.control} name="maxUnpaidFine" empty="Isi angka bulat" />. Anggota dengan denda di atas angka ini tidak dapat meminjam.
            </>
          }
        >
          {(control) => <Input {...control} {...form.register("maxUnpaidFine", wholeNumber)} className="h-9" inputMode="numeric" autoComplete="off" />}
        </FormField>
        <FormField label="Lama buku reservasi ditahan (hari buka)" error={errors.holdDays?.message} description="Setelah itu buku diberikan ke antrean berikutnya.">
          {(control) => <Input {...control} {...form.register("holdDays", wholeNumber)} className="h-9" inputMode="numeric" autoComplete="off" />}
        </FormField>
      </FieldGroup>
      <SaveButton saving={isSubmitting} />
    </form>
  )
}

function IconAction({ label, icon: Icon, onClick }: { label: string; icon: React.ComponentType; onClick: (button: HTMLElement) => void }) {
  return (
    <Button variant="ghost" size="icon" className="max-md:size-11" aria-label={label} onClick={(event) => onClick(event.currentTarget)}>
      <Icon />
    </Button>
  )
}

const ACTIONS_CLASS = "w-24 text-end [th&]:text-transparent"

/** A paged table without search, for the short lists on this page. */
function RulesTable<K extends "member-types" | "holidays">({ resource, label, columns, empty }: { resource: K; label: string; columns: DataColumn<Resources[K]>[]; empty: React.ReactNode }) {
  const [query, setQuery] = useState({ page: 1, pageSize: 10 })
  const list = useList<Resources, K>(resource, query)
  if (list.isError) {
    return <ErrorState error={list.error} onRetry={() => list.refetch()} />
  }
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <DataTable label={label} columns={columns} rows={list.data?.rows} getRowId={(row) => row.id} loading={list.isPending} skeletonRows={2} sort={[]} onSortChange={() => {}} empty={empty} />
      {list.data && list.data.total > 10 && (
        <DataTablePagination
          page={list.data.page}
          pageSize={list.data.pageSize}
          total={list.data.total}
          pageCount={list.data.pageCount}
          onPageChange={(page) => setQuery({ ...query, page })}
          onPageSizeChange={(pageSize) => setQuery({ page: 1, pageSize })}
        />
      )}
    </div>
  )
}

const typeColumns = (show: Dialogs["show"]): DataColumn<MemberType>[] => [
  {
    id: "name",
    header: "Jenis",
    className: "max-w-48",
    cell: (type) => (
      <div className="flex min-w-0 flex-col">
        <span className="truncate font-medium">{type.name}</span>
        <span className="text-xs text-muted-foreground">{type.memberCount} anggota</span>
      </div>
    ),
  },
  { id: "loanLimit", header: "Maks. buku", cell: (type) => type.loanLimit },
  { id: "loanDays", header: "Lama", cell: (type) => `${type.loanDays} hari` },
  { id: "maxRenewals", header: "Perpanjang", cell: (type) => `${type.maxRenewals}×` },
  { id: "dailyFine", header: "Denda/hari", cell: (type) => formatRupiah(type.dailyFine) },
  { id: "maxFine", header: "Denda maks.", cell: (type) => (type.maxFine === null ? "Tanpa batas" : formatRupiah(type.maxFine)) },
  {
    id: "actions",
    header: "Aksi",
    className: ACTIONS_CLASS,
    cell: (type) => (
      <>
        <IconAction label={`Ubah ${type.name}`} icon={PencilIcon} onClick={(button) => show({ kind: "type", type }, button)} />
        <IconAction label={`Hapus ${type.name}`} icon={Trash2Icon} onClick={(button) => show({ kind: "delete-type", type }, button)} />
      </>
    ),
  },
]

const holidayColumns = (show: Dialogs["show"]): DataColumn<Holiday>[] => [
  { id: "date", header: "Tanggal", cell: (holiday) => formatDay(holiday.date) },
  { id: "name", header: "Nama", className: "max-w-48 truncate", cell: (holiday) => holiday.name },
  {
    id: "actions",
    header: "Aksi",
    className: ACTIONS_CLASS,
    cell: (holiday) => <IconAction label={`Hapus ${holiday.name}, ${formatDay(holiday.date)}`} icon={Trash2Icon} onClick={(button) => show({ kind: "delete-holiday", holiday }, button)} />,
  },
]

function AddButton({ children, buttonRef, onClick }: { children: string; buttonRef?: React.Ref<HTMLButtonElement>; onClick: (button: HTMLElement) => void }) {
  return (
    <Button ref={buttonRef} variant="outline" className="max-md:h-11" onClick={(event) => onClick(event.currentTarget)}>
      <PlusIcon data-icon="inline-start" />
      {children}
    </Button>
  )
}

/** The lending rules of PRD section 5. Admins only; the page and the API check the role. */
export function RulesPage() {
  const dialogs = useDialog<RulesDialog>()
  const { dialog, show, close } = dialogs
  const addType = useRef<HTMLButtonElement>(null)

  return (
    <>
      <Alert role="note">
        <InfoIcon />
        <AlertTitle>Perubahan berlaku untuk pinjaman baru</AlertTitle>
        <AlertDescription>Jatuh tempo dan tarif denda pinjaman yang sedang berjalan tidak berubah.</AlertDescription>
      </Alert>

      <SettingsCard
        icon={UsersIcon}
        title="Jenis anggota"
        description="Batas pinjam dan denda untuk setiap jenis."
        action={
          <AddButton buttonRef={addType} onClick={(button) => show({ kind: "type" }, button)}>
            Tambah jenis
          </AddButton>
        }
      >
        <RulesTable
          resource="member-types"
          label="Jenis anggota"
          columns={typeColumns(show)}
          empty={<EmptyState icon={UsersIcon} className="border" title="Belum ada jenis anggota" description="Tambahkan minimal satu jenis sebelum mendaftarkan anggota." />}
        />
      </SettingsCard>

      <WithSettings>
        {(settings) => (
          <SettingsCard icon={ScaleIcon} title="Aturan umum" description="Berlaku untuk semua jenis anggota.">
            <GeneralForm settings={settings} />
          </SettingsCard>
        )}
      </WithSettings>

      <SettingsCard
        icon={CalendarOffIcon}
        title="Hari libur"
        description="Tanggal tutup selain hari tutup mingguan. Tidak dihitung sebagai hari telat."
        action={<AddButton onClick={(button) => show({ kind: "holiday" }, button)}>Tambah hari libur</AddButton>}
      >
        <RulesTable
          resource="holidays"
          label="Hari libur"
          columns={holidayColumns(show)}
          empty={<EmptyState icon={CalendarOffIcon} className="border" title="Belum ada hari libur" description="Tambahkan tanggal merah atau libur sekolah." />}
        />
      </SettingsCard>

      <DialogHost
        state={dialogs}
        fallback={addType}
        form={
          dialog?.kind === "type" ? <TypeForm key={dialog.type?.id} type={dialog.type} onDone={close} /> : dialog?.kind === "holiday" ? <HolidayForm onDone={close} /> : null
        }
        confirm={
          dialog?.kind === "delete-type" ? (
            <DeleteConfirm
              key={dialog.type.id}
              title={`Hapus jenis "${dialog.type.name}"?`}
              description="Hanya jenis yang tidak dipakai anggota yang dapat dihapus."
              success={`${dialog.type.name} dihapus`}
              invalidate={["member-types"]}
              run={() => adapter.remove("member-types", dialog.type.id)}
              onDone={close}
            />
          ) : dialog?.kind === "delete-holiday" ? (
            <DeleteConfirm
              key={dialog.holiday.id}
              title={`Hapus ${dialog.holiday.name}?`}
              description={`Tanggal ${formatDay(dialog.holiday.date)} kembali dihitung sebagai hari buka.`}
              success={`${dialog.holiday.name} dihapus`}
              invalidate={["holidays"]}
              run={() => adapter.remove("holidays", dialog.holiday.id)}
              onDone={close}
            />
          ) : null
        }
      />
    </>
  )
}
