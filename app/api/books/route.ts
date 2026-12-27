import { bookSchema } from "@/lib/schemas/catalog"
import { readBody, readList, route } from "@/server/api"
import { BOOK_FILTERS, BOOK_SORTS, createBook, listBooks } from "@/server/services/books"

export const GET = route(["admin", "librarian"], ({ request }) => listBooks(readList(request, { sort: BOOK_SORTS, filters: BOOK_FILTERS })))

export const POST = route(["admin", "librarian"], async ({ request, user }) => createBook(await readBody(request, bookSchema), user.id))
