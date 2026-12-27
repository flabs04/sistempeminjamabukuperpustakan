"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { Controller, useForm } from "react-hook-form"
import { z } from "zod"

import { Checkbox } from "@/components/ui/checkbox"
import { DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Field, FieldContent, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { Skeleton } from "@/components/ui/skeleton"
import { Textarea } from "@/components/ui/textarea"
import { FormAlert, FormField, showApiError } from "@/features/users/form-parts"
import { formatDay } from "@/features/users/user-parts"
import { useKitMutation, useList } from "@/kit/data/hooks"
import { ErrorState } from "@/kit/ui-patterns/query-state"
import { adapter, type Resources } from "@/lib/data"
import { formatPhone } from "@/lib/format"
import { request } from "@/lib/http-adapter"
import { MEMBER_STATUSES, memberSchema, type Member, type MemberType } from "@/lib/schemas/members"

import { DeleteConfirm, DialogHost, FormFooter, type useDialog } from "./dialog-parts"
import { STATUS_LABELS } from "./member-status"

export type MemberDialog = { kind: "create" } | { kind: "edit" | "delete"; member: Member }

const formSchema = memberSchema.extend({ status: z.enum(MEMBER_STATUSES) })
type FormInput = z.input<typeof formSchema>
type FormOutput = z.output<typeof formSchema>

const SELECT_CLASS = "w-full [&_select]:h-9"

function MemberFields({ member, types, onDone }: { member?: Member; types: MemberType[]; onDone: () => void }) {
  const form = useForm<FormInput, unknown, FormOutput>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      name: member?.name ?? "",
      memberTypeId: member?.memberTypeId ?? (types.length === 1 ? types[0].id : ""),
      identityNumber: member?.identityNumber ?? "",
      classOrUnit: member?.classOrUnit ?? "",
      email: member?.email ?? "",
      phone: formatPhone(member?.phone ?? ""),
      address: member?.address ?? "",
      expiresOn: member?.expiresOn ?? null,
      waOptIn: !!member?.waOptInAt,
      status: member?.status ?? "active",
    },
  })
  const { errors, isSubmitting } = form.formState
  const save = useKitMutation(
    ({ status, ...input }: FormOutput) =>
      member ? request<Member>(`/api/members/${member.id}`, "PATCH", { ...input, status }) : request<Member>("/api/members", "POST", input),
    {
      success: (saved) => (member ? { title: `Data ${saved.name} diperbarui` } : { title: `${saved.name} ditambahkan`, description: `Kode anggota: ${saved.code}` }),
      // Loans and fines show the member's name.
      invalidate: ["members", "member-types", "loans", "fines"],
    }
  )
  const submit = form.handleSubmit(async (input) => {
    try {
      await save.mutateAsync(input)
      onDone()
    } catch (error) {
      showApiError(form, error)
    }
  })

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-4">
      <FormAlert message={errors.root?.message} />
      <FieldGroup className="gap-4">
        <FormField label="Nama" error={errors.name?.message}>
          {(control) => <Input {...control} {...form.register("name")} className="h-9" autoComplete="off" maxLength={150} />}
        </FormField>
        <FormField label="Jenis anggota" error={errors.memberTypeId?.message} description="Menentukan jumlah buku, lama pinjam, dan denda.">
          {(control) => (
            <NativeSelect {...control} {...form.register("memberTypeId")} className={SELECT_CLASS}>
              <NativeSelectOption value="" disabled>
                Pilih jenis
              </NativeSelectOption>
              {types.map((type) => (
                <NativeSelectOption key={type.id} value={type.id}>
                  {type.name}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          )}
        </FormField>
        {member && (
          <FormField label="Status" error={errors.status?.message} description="Hanya anggota aktif yang dapat meminjam.">
            {(control) => (
              <NativeSelect {...control} {...form.register("status")} className={SELECT_CLASS}>
                {MEMBER_STATUSES.map((status) => (
                  <NativeSelectOption key={status} value={status}>
                    {STATUS_LABELS[status]}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            )}
          </FormField>
        )}
        <FormField label="Nomor induk (opsional)" error={errors.identityNumber?.message} description="Misalnya NIS, NIM, atau NIP.">
          {(control) => <Input {...control} {...form.register("identityNumber")} className="h-9" autoComplete="off" />}
        </FormField>
        <FormField label="Kelas atau unit (opsional)" error={errors.classOrUnit?.message}>
          {(control) => <Input {...control} {...form.register("classOrUnit")} className="h-9" autoComplete="off" />}
        </FormField>
        <FormField label="Berlaku sampai (opsional)" error={errors.expiresOn?.message} description="Kosongkan bila tidak ada batas waktu.">
          {(control) => <Input {...control} {...form.register("expiresOn", { setValueAs: (value) => value || null })} className="h-9" type="date" />}
        </FormField>
        <FormField label="Nomor WhatsApp (opsional)" error={errors.phone?.message} description="Contoh: 0812-3456-7890.">
          {(control) => <Input {...control} {...form.register("phone")} className="h-9" type="tel" autoComplete="off" />}
        </FormField>
        <Controller
          control={form.control}
          name="waOptIn"
          render={({ field }) => (
            <Field orientation="horizontal">
              <Checkbox id="wa-opt-in" aria-describedby="wa-opt-in-help" checked={field.value} onCheckedChange={field.onChange} onBlur={field.onBlur} />
              <FieldContent>
                <FieldLabel htmlFor="wa-opt-in">Anggota setuju menerima pesan WhatsApp otomatis</FieldLabel>
                <FieldDescription id="wa-opt-in-help">
                  Misalnya pengingat sebelum buku jatuh tempo. Tanyakan dulu kepada anggota sebelum mencentang. Bila anggota berubah pikiran, hapus centang ini dan pesan otomatis
                  berhenti.
                  {member?.waOptInAt && ` Disetujui ${formatDay(member.waOptInAt)}.`}
                </FieldDescription>
              </FieldContent>
            </Field>
          )}
        />
        <FormField label="Email (opsional)" error={errors.email?.message}>
          {(control) => <Input {...control} {...form.register("email")} className="h-9" type="email" autoComplete="off" />}
        </FormField>
        <FormField label="Alamat (opsional)" error={errors.address?.message}>
          {(control) => <Textarea {...control} {...form.register("address")} rows={2} />}
        </FormField>
      </FieldGroup>
      <FormFooter saving={isSubmitting} submit={member ? "Simpan perubahan" : "Tambah anggota"} />
    </form>
  )
}

function MemberForm({ member, onDone }: { member?: Member; onDone: () => void }) {
  const types = useList<Resources, "member-types">("member-types", { pageSize: 100 })
  return (
    <>
      <DialogHeader>
        <DialogTitle className="pe-8 leading-snug break-words">{member ? `Ubah ${member.name}` : "Tambah anggota"}</DialogTitle>
        <DialogDescription>{member ? `Kode anggota ${member.code}.` : "Kode anggota dibuat otomatis setelah disimpan."}</DialogDescription>
      </DialogHeader>
      {types.data ? (
        <MemberFields member={member} types={types.data.rows} onDone={onDone} />
      ) : types.isError ? (
        <ErrorState error={types.error} onRetry={() => types.refetch()} />
      ) : (
        <Skeleton className="h-96" />
      )}
    </>
  )
}

export function MemberDialogs({
  state,
  fallback,
  onDeleted,
}: {
  state: ReturnType<typeof useDialog<MemberDialog>>
  fallback: React.RefObject<HTMLElement | null>
  onDeleted?: () => void
}) {
  const { dialog, close } = state
  return (
    <DialogHost
      state={state}
      fallback={fallback}
      form={
        dialog?.kind === "create" ? (
          <MemberForm onDone={close} />
        ) : dialog?.kind === "edit" ? (
          <MemberForm key={dialog.member.id} member={dialog.member} onDone={close} />
        ) : null
      }
      confirm={
        dialog?.kind === "delete" && (
          <DeleteConfirm
            key={dialog.member.id}
            title={`Hapus ${dialog.member.name}?`}
            description="Data anggota ini hilang permanen. Anggota yang pernah meminjam tidak dapat dihapus; ubah statusnya menjadi Tidak aktif."
            success={`${dialog.member.name} dihapus`}
            invalidate={["members", "member-types"]}
            run={() => adapter.remove("members", dialog.member.id)}
            onDone={() => {
              close()
              onDeleted?.()
            }}
          />
        )
      }
    />
  )
}
