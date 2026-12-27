import { updateBookSchema } from "@/lib/schemas/catalog"
import { readBody, route } from "@/server/api"
import { deleteBook, getBook, updateBook } from "@/server/services/books"

type Params = { id: string }

export const GET = route<Params>(["admin", "librarian"], ({ params }) => getBook(params.id))

export const PATCH = route<Params>(["admin", "librarian"], async ({ request, user, params }) => updateBook(params.id, await readBody(request, updateBookSchema), user.id))

export const DELETE = route<Params>(["admin", "librarian"], ({ user, params }) => deleteBook(params.id, user.id))
