import { releaseVideo } from '../media/release-video.js'
import { randomUUID } from 'node:crypto'
import { json, Router, type Request, type Response } from 'express'
import type { Pool } from 'pg'
import { z } from 'zod'
import { ContentError, contentErrors } from '../../content-errors.js'
import { transaction } from '../../db/pool.js'
import { auditState, recordChange } from '../../db/audit.js'
import { filters, person, readPeople, readTags, requirePortrait, savePerson, status, tag } from './store.js'

const missing = () => new ContentError(404,'NOT_FOUND','Запись не найдена.')
const publication = z.strictObject({ status })
const createPerson = person.extend({ id: z.uuidv4().optional() })
const createTag = tag.extend({ id: z.uuidv4().optional() })

export function specialistRouter(pool: Pool | undefined, admin: boolean) {
  const router = Router()
  router.use(['/specialists','/specializations'], (_req,res,next) => {
    res.locals.requestId ??= randomUUID()
    res.set('Cache-Control','no-store')
    if (!pool) throw new ContentError(503,'DEPENDENCY_UNAVAILABLE','База данных не настроена.')
    next()
  })
  for (const table of ['specialists','specializations'] as const) {
    const people = table === 'specialists'
    const entity = people ? 'specialist' : 'specialization'
    const base = '/' + table
    const read = people ? readPeople : readTags
    router.get(base, async (req,res) => {
      const query = filters.parse(req.query)
      if (!admin) delete query.status
      res.json({ items: await read(pool!,admin,undefined,query) })
    })
    router.get(base+'/:id', async (req,res) => {
      const id = z.uuid().safeParse(req.params.id)
      if (!id.success) throw missing()
      const [row] = await read(pool!,admin,id.data)
      if (!row) throw missing()
      if (admin) res.set('ETag','"'+row.revision+'"')
      res.json(row)
    })
    if (!admin) continue
    const body = json({limit:'64kb'})
    async function write(req: Request,res: Response) {
      const create = req.method === 'POST'
      const remove = req.method === 'DELETE'
      const publish = req.method === 'PATCH'
      const id = create ? z.uuidv4().toLowerCase().optional().parse(req.body?.id) ?? randomUUID() : z.uuid().toLowerCase().parse(req.params.id)
      const { mode,telegramId } = res.locals.adminSession
      const result = await transaction(pool!,async db => {
        let current
        if (!create) {
          const match = req.get('If-Match')
          if (!match) throw new ContentError(428,'PRECONDITION_REQUIRED','Укажите версию записи.')
          current = (await db.query(`SELECT * FROM ${table} WHERE id=$1 FOR UPDATE`,[id])).rows[0]
          if (!current) throw missing()
          if (match !== '"'+current.revision+'"') throw new ContentError(412,'STALE_REVISION',
            'Запись уже изменена. Откройте её заново.',{ currentRevision:current.revision })
        }
        const before = create ? undefined : await auditState(db,entity,id)
        if (remove) {
          await db.query(`DELETE FROM ${table} WHERE id=$1`,[id])
          if (current.video_id === id) await releaseVideo(db,id)
        } else if (publish) {
          const data = publication.parse(req.body)
          if (data.status === 'published') requirePortrait(current.portrait_id)
          const set = "SET status=$2,published_at=CASE WHEN $2='published' THEN now() END WHERE id=$1 AND status<>$2"
          await db.query('UPDATE specialists '+set,[id,data.status])
          if (current.video_id === id) await db.query('UPDATE videos '+set,[id,data.status])
        } else if (people) {
          await savePerson(db,id,(create ? createPerson : person).parse(req.body),current,telegramId?.toString())
        } else {
          const data = (create ? createTag : tag).parse(req.body)
          await db.query(create ? 'INSERT INTO specializations(id,title,position) VALUES ($1,$2,$3)'
            : 'UPDATE specializations SET title=$2,position=$3 WHERE id=$1',[id,data.title,data.position])
        }
        const row = remove ? null : (await read(db,true,id))[0]
        if (current?.revision !== row?.revision) await recordChange(db,{ before,
          actor:mode,telegramId:telegramId?.toString(),requestId:res.locals.requestId,
          action:entity+'.'+(create?'create':remove?'delete':publish?'status':'update'),entity,entityId:id,
          oldRevision:current?.revision,newRevision:row?.revision,fields:remove ? [] : Object.keys(req.body),
        })
        return row
      })
      if (!result) { res.status(204).end(); return }
      if (create) res.status(201).location('/api/admin/v1'+base+'/'+id)
      res.set('ETag','"'+result.revision+'"').json(result)
    }
    router.post(base,body,write)
    router.put(base+'/:id',body,write)
    router.delete(base+'/:id',write)
    if (people) router.patch(base+'/:id/status',body,write)
  }
  return router.use(contentErrors)
}
