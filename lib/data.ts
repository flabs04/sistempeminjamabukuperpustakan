import type { Book, Category, Copy, Shelf } from "@/lib/schemas/catalog"
import type { Fine } from "@/lib/schemas/fines"
import type { Loan } from "@/lib/schemas/loans"
import type { Holiday, Member, MemberType } from "@/lib/schemas/members"
import type { StaffUser } from "@/lib/schemas/users"

import { createHttpAdapter } from "./http-adapter"

/** Every resource the screens read and write; each key is a path under /api. */
export type Resources = {
  users: StaffUser
  books: Book
  copies: Copy
  categories: Category
  shelves: Shelf
  members: Member
  "member-types": MemberType
  holidays: Holiday
  loans: Loan
  fines: Fine
}

export const adapter = createHttpAdapter<Resources>()
