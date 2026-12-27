import { createHash, randomBytes, randomUUID } from 'node:crypto'
import type { Pool, PoolClient } from 'pg'
import { recordChange } from '../../db/audit.js'
import { transaction } from '../../db/pool.js'

type Owners = ReadonlySet<number>
type User = { id: number; first_name: string; last_name?: string; username?: string }
export type Member = {
  id: string; telegram_id: string; display_name: string; username: string | null
  state: 'pending' | 'active' | 'rejected' | 'revoked'
  decided_at: Date; decided_by: string
}
type Issued = { id: string; state: 'issued'; expires_at: Date; created_by: string }
export type Role = 'owner' | 'admin'

// Even configured owners require a working database. Reject initData from a previous grant.
export async function roleFor(pool: Pool, owners: Owners, user: number, issued?: number): Promise<Role | null> {
  const { rows: [row] } = await pool.query(`
    SELECT EXISTS (SELECT FROM admin_invitations WHERE telegram_id=$1 AND state='active'
      AND ($2::bigint IS NULL OR floor(extract(epoch FROM decided_at)) <= $2)) AS active,
    EXISTS (SELECT FROM admin_invitations WHERE telegram_id=$1
      AND floor(extract(epoch FROM revoked_at)) >= $2) AS stale`, [user, issued ?? null])
  if (row.stale) return null
  if (owners.has(user)) return 'owner'
  return row.active ? 'admin' : null
}

const digest = (token: string) => createHash('sha256').update(token).digest()
const columns = 'id, state, created_by, expires_at, telegram_id, display_name, username, decided_at, decided_by'
function audit(db: PoolClient, action: string, id: string, actor: number, subject?: string) {
  return recordChange(db, {
    actor: 'bot', telegramId: String(actor), requestId: randomUUID(), entity: 'adminAccess',
    entityId: id, action: 'access.' + action, fields: ['state'], subjectId: subject,
  })
}

export function accessStore(pool: Pool, owners: Owners) {
  function requireOwner(actor: number) {
    if (!owners.has(actor)) throw new Error('Owner required')
  }
  // Serialize rare changes across invitations too, including competing requests for the same ID.
  function write<T>(run: (db: PoolClient) => Promise<T>) {
    return transaction(pool, async db => {
      await db.query('SELECT pg_advisory_xact_lock(81020,11)')
      return run(db)
    })
  }
  return {
    async list(actor: number, pending: boolean, offset = 0) {
      requireOwner(actor)
      const states = pending ? ['issued','pending'] : ['active']
      return (await pool.query<Member | Issued>(`SELECT ${columns} FROM admin_invitations
        WHERE state=ANY($1) AND (state='active' OR expires_at>now())
        ORDER BY created_at DESC,id LIMIT 11 OFFSET $2`, [states,offset])).rows
    },
    async member(actor: number, id: string) {
      requireOwner(actor)
      return (await pool.query<Member>(`SELECT ${columns} FROM admin_invitations
        WHERE id=$1 AND state IN ('active','pending') AND (state='active' OR expires_at>now())`, [id])).rows[0]
    },
    invite(actor: number) {
      requireOwner(actor)
      return write(async db => {
        const token = randomBytes(32).toString('base64url')
        const { rows: [row] } = await db.query<Issued>(`INSERT INTO admin_invitations(token_hash,created_by)
          VALUES ($1,$2) RETURNING id,expires_at`, [digest(token),actor])
        await audit(db,'invite',row.id,actor)
        return { id: row.id, token }
      })
    },
    claim(token: string, user: User) {
      return write(async db => {
        if (owners.has(user.id) || !/^[\w-]{43}$/.test(token)) return
        const name = [user.first_name,user.last_name].filter(Boolean).join(' ').replace(/[\r\n\u202a-\u202e\u2066-\u2069]/g,' ').slice(0,250)
        const { rows: [row] } = await db.query<Member>(`UPDATE admin_invitations SET state='pending',token_hash=NULL,
          telegram_id=$2,display_name=$3,username=$4,requested_at=clock_timestamp()
          WHERE token_hash=$1 AND state='issued' AND expires_at>clock_timestamp()
          AND NOT EXISTS (SELECT FROM admin_invitations WHERE telegram_id=$2
            AND (state='active' OR (state='pending' AND expires_at>clock_timestamp())))
          RETURNING ${columns}`, [digest(token),user.id,name,user.username ?? null])
        if (row) await audit(db,'request',row.id,user.id,row.telegram_id)
        return row
      })
    },
    cancel(actor: number, id: string) {
      requireOwner(actor)
      return write(async db => {
        const result = await db.query(`UPDATE admin_invitations SET state='cancelled',token_hash=NULL,
          decided_at=clock_timestamp(),decided_by=$2 WHERE id=$1 AND state='issued' AND expires_at>clock_timestamp()`, [id,actor])
        if (result.rowCount) await audit(db,'cancel',id,actor)
        return !!result.rowCount
      })
    },
    decide(actor: number, id: string, approve: boolean) {
      requireOwner(actor)
      return write(async db => {
        const { rows: [row] } = await db.query<Member>(`UPDATE admin_invitations SET state=$3,
          decided_at=clock_timestamp(),decided_by=$2 WHERE id=$1 AND state='pending' AND expires_at>clock_timestamp()
          AND telegram_id<>ALL($4::bigint[]) RETURNING ${columns}`, [id,actor,approve?'active':'rejected',[...owners]])
        if (!row) return
        await audit(db,approve?'approve':'reject',id,actor,row.telegram_id)
        if (approve) await audit(db,'grant',id,actor,row.telegram_id)
        return row
      })
    },
    revoke(actor: number, id: string) {
      requireOwner(actor)
      return write(async db => {
        const { rows: [row] } = await db.query<Member>(`UPDATE admin_invitations SET state='revoked',
          revoked_at=clock_timestamp(),revoked_by=$2 WHERE id=$1 AND state='active'
          AND telegram_id<>ALL($3::bigint[]) RETURNING ${columns}`, [id,actor,[...owners]])
        if (row) await audit(db,'revoke',id,actor,row.telegram_id)
        return row
      })
    },
    async remember(actor: number, id: string, message: number) {
      requireOwner(actor)
      await pool.query('INSERT INTO admin_notifications VALUES ($1,$2,$3) ON CONFLICT DO NOTHING',[id,actor,message])
    },
    async notifications(actor: number, id: string) {
      requireOwner(actor)
      return (await pool.query<{owner_id:string;message_id:string}>(
        'SELECT owner_id,message_id FROM admin_notifications WHERE invitation_id=$1', [id])).rows
    },
  }
}
