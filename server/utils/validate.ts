import { z } from 'zod'
import type { H3Event } from 'h3'

/** Parses the JSON body with a zod schema; responds 422 with per-field messages when invalid. */
export async function validateBody<T extends z.ZodType>(event: H3Event, schema: T): Promise<z.output<T>> {
  const result = schema.safeParse(await readBody(event).catch(() => undefined))
  if (result.success) return result.data
  throw createError({
    statusCode: 422,
    message: result.error.issues[0]?.message ?? 'Please check the form and try again.',
    data: { fields: z.flattenError(result.error).fieldErrors }
  })
}

/** Same as validateBody, for the URL query string. */
export function validateQuery<T extends z.ZodType>(event: H3Event, schema: T): z.output<T> {
  const result = schema.safeParse(getQuery(event))
  if (result.success) return result.data
  throw createError({ statusCode: 422, message: result.error.issues[0]?.message ?? 'Please check the request and try again.' })
}

/** Turns a Supabase/PostgREST error into a safe 500 without leaking internals to the client. */
export function dbError(error: { message: string } | null, context: string): never {
  console.error(`[db] ${context}:`, error?.message)
  throw createError({ statusCode: 500, message: 'Something went wrong on our side. Please try again.' })
}
