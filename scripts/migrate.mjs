// Applies supabase/migrations/*.sql in filename order, each in its own transaction.
// Applied files are recorded in the (non-API) `migrations.applied` table, so re-running is safe.
//   npm run db:migrate            apply pending migrations
//   npm run db:migrate -- --status list applied / pending without changing anything
import { readdir, readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import postgres from 'postgres'

const url = process.env.SUPABASE_DB_URL
if (!url || url.includes('YOUR-')) {
  console.error('Set SUPABASE_DB_URL in .env (Supabase → Connect → Session pooler connection string).')
  process.exit(1)
}

const dir = new URL('../supabase/migrations/', import.meta.url)
const files = (await readdir(dir)).filter(f => f.endsWith('.sql')).sort()
const sql = postgres(url, { ssl: 'require', max: 1, onnotice: () => {} })

try {
  await sql`create schema if not exists migrations`
  await sql`create table if not exists migrations.applied (
    name text primary key, checksum text not null, applied_at timestamptz not null default now())`
  const applied = new Map((await sql`select name, checksum from migrations.applied`).map(r => [r.name, r.checksum]))

  for (const file of files) {
    const body = await readFile(new URL(file, dir), 'utf8')
    const checksum = createHash('sha256').update(body).digest('hex').slice(0, 16)
    if (applied.has(file)) {
      if (applied.get(file) !== checksum) console.warn(`! ${file} changed after it was applied — add a new migration instead of editing it.`)
      else console.log(`✓ ${file}`)
      continue
    }
    if (process.argv.includes('--status')) {
      console.log(`· ${file} (pending)`)
      continue
    }
    await sql.begin(async (tx) => {
      await tx.unsafe(body)
      await tx`insert into migrations.applied (name, checksum) values (${file}, ${checksum})`
    })
    console.log(`+ ${file} applied`)
  }
} catch (err) {
  console.error(`Migration failed: ${err.message}`)
  process.exitCode = 1
} finally {
  await sql.end()
}
