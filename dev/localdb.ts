import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
/** The real database code, running in memory, for tests and for `npm run dev`. */
export async function localDb() {
  const db = new PGlite()
  await db.exec('create role anon; create role authenticated; ' + readFileSync(new URL('../db/live.sql', import.meta.url), 'utf8'))
  const dm = (await db.query<{ c: string }>("select dnd.new_campaign('Test table') c")).rows[0].c
  const call = async (fn: 'dnd_state' | 'dnd_act' | 'dnd_buff' | 'dnd_hit' | 'dnd_map' | 'dnd_backup' | 'dnd_fight', a: Record<string, unknown>) => {
    const r = fn === 'dnd_state' ? await db.query<{ r: any }>('select public.dnd_state($1, $2) r', [a.code, a.lib ?? 0])
      : fn === 'dnd_map' ? await db.query<{ r: any }>('select public.dnd_map($1, $2) r', [a.key, a.rev ?? -1])
      : fn === 'dnd_buff' || fn === 'dnd_hit' || fn === 'dnd_backup' ? await db.query<{ r: any }>(`select public.${fn}($1, $2::jsonb, $3) r`, [a.code, JSON.stringify(a.a ?? {}), a.lib ?? 0])
      : fn === 'dnd_fight' ? await db.query<{ r: any }>('select public.dnd_fight($1, $2::jsonb) r', [a.code, JSON.stringify(a.a ?? {})])
      : await db.query<{ r: any }>('select public.dnd_act($1, $2, $3::jsonb, $4) r', [a.code, a.act, JSON.stringify(a.a ?? {}), a.lib ?? 0])
    return r.rows[0].r
  }
  return { db, dm, call }
}
