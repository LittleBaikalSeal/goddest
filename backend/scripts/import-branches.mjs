// One-time import of the existing site. Run from backend with writes stopped.
import { createHash, randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { Client } from 'minio'
import { databaseConfig, storageConfig } from '../dist/config.js'
import { createPool, transaction } from '../dist/db/pool.js'
import { schemaReady } from '../dist/db/schema.js'
import { recordChange } from '../dist/db/audit.js'
import { listContacts } from '../dist/features/contacts/legacy.js'
import { createBranch } from '../dist/features/contacts/branch-input.js'
import { insertBranch, readBranches } from '../dist/features/contacts/branches.js'
import { openImage, maxImageBytes } from '../dist/features/media/images.js'

const testId = '8428ae26-89e8-45c6-b5df-dbda666f04ad'
const contacts = (await listContacts()).filter(row => row.id !== testId)
assert.ok(contacts.some(row => row.id === 'ablukova'), 'Не найден филиал Аблукова. Проверьте STORAGE_DIR.')
const oid = { ablukova:'85798943070', novosondetskiy:'87475383722', 'yugo-zapadnaya':'131019265778' }
const branches = contacts.map(({ id, address, phone, mapUrl }, position) => createBranch.parse({
  slug:id, address, phone, mapUrl, position, mapOid:oid[id] ?? null,
  ...(id === 'ablukova' && {
    hours:Object.fromEntries(Array.from({ length:7 }, (_,i) => [i+1, [['10:00','20:00']]])),
    directions:[
      { title:'С Центра (ул. Гончарова)', text:'От ЦБ: прямо по Гончарова, у Обелиска направо на Минаева. За «Аквамоллом» направо на Аблукова, объедьте ТЦ с торца и направо к воротам ЖК «Аквамарин».' },
      { title:'С Заволжья (Левого берега)', text:'С левого берега: через Императорский мост по «восьмёрке» на Минаева. За «Аквамоллом» направо на Аблукова, объедьте ТЦ с торца и направо к воротам ЖК «Аквамарин».' },
    ],
    entrance:'Звоните +7 902 355-55-86 — откроем. Далее прямо, 4-й дом, вход со двора («Богиня», Аблукова, 14).',
  }),
}))
// Rotate the old circular order so its central photo is first.
const names = ['green-room','purple-room','treatment-room','light-room','reception']
const photos = []
const digest = data => createHash('sha256').update(data).digest()
for (const name of names) {
  const file = name + '.webp'
  const bytes = await readFile(new URL('../../frontend/src/features/contacts/assets/'+file,import.meta.url))
  assert.ok(bytes.length <= maxImageBytes)
  const { image, format, width, height } = await openImage(bytes)
  const meta = await image.metadata()
  assert.ok(format === 'webp' && width <= 1920 && !meta.exif && !meta.xmp && !meta.iptc && !meta.orientation)
  await image.raw().toBuffer()
  photos.push({file,bytes,width,height,sha:digest(bytes),id:randomUUID()})
}
const pool = createPool(databaseConfig(process.env))
const {bucket,...config} = storageConfig(process.env)
const storage = new Client(config)
const requestId = randomUUID()
const existing = () => pool.query("SELECT FROM admin_audit WHERE action='branch.import' LIMIT 1")
try {
  assert.ok(await schemaReady(pool))
  if (!(await existing()).rowCount) {
    assert.equal((await pool.query('SELECT FROM branches LIMIT 1')).rowCount,0,'Импорт возможен только в пустой список')
    // Source WebPs are the exact optimized images used by the site. Avoid lossy recompression.
    for (const photo of photos) {
      photo.original = 'originals/'+photo.id+'/source'
      photo.variant = 'variants/'+photo.id+'/image/1.webp'
      for (const key of [photo.original,photo.variant]) {
        await storage.putObject(bucket,key,photo.bytes,photo.bytes.length,{'Content-Type':'image/webp'})
        const hash = createHash('sha256')
        for await (const chunk of await storage.getObject(bucket,key)) hash.update(chunk)
        assert.deepEqual(hash.digest(),photo.sha)
      }
    }
    await transaction(pool,async client => {
      await client.query('LOCK TABLE branches IN SHARE ROW EXCLUSIVE MODE')
      assert.equal((await client.query('SELECT FROM branches LIMIT 1')).rowCount,0)
      for (const branch of branches) {
        const id = randomUUID()
        await insertBranch(client,id,branch)
        if (branch.slug === 'ablukova') {
          for (const [position,p] of photos.entries()) {
            const props = [p.id,p.bytes.length,p.sha,p.width,p.height]
            await client.query(`INSERT INTO media_assets(id,bytes,sha256,width,height,object_key,original_name,kind,state,mime,requested_profiles)
              VALUES ($1,$2,$3,$4,$5,$6,$7,'image','ready','image/webp',ARRAY['image'])`,[...props,p.original,p.file])
            await client.query(`INSERT INTO media_variants(asset_id,bytes,sha256,width,height,object_key,profile,recipe,mime)
              VALUES ($1,$2,$3,$4,$5,$6,'image',1,'image/webp')`,[...props,p.variant])
            await client.query('INSERT INTO branch_media(branch_id,asset_id,position) VALUES ($1,$2,$3)',[id,p.id,position])
          }
        }
        const { rows:[row] } = await client.query("UPDATE branches SET status='published',published_at=now() WHERE id=$1 RETURNING revision",[id])
        await recordChange(client,{ actor:'system',requestId,action:'branch.import',entity:'branch',entityId:id,
          newRevision:row.revision,fields:[...Object.keys(branch),'status','interiorPhotos'] })
      }
    })
  }
  // Also runs on a second invocation. Never overwrite subsequent administrative changes.
  for (const branch of branches) {
    const [saved] = await readBranches(pool,false,{ key:branch.slug })
    assert.ok(saved,'Филиал не опубликован. Повторный импорт не изменяет данные.')
    for (const [key,value] of Object.entries(branch)) assert.deepEqual(saved[key],value,key)
    if (branch.slug !== 'ablukova') continue
    assert.equal(saved.interiorPhotos.length,photos.length)
    for (const [i,{ id }] of saved.interiorPhotos.entries()) {
      const { rows:[row] } = await pool.query(`SELECT a.object_key AS original,v.object_key AS variant,a.sha256,v.sha256 AS output
        FROM media_assets a JOIN media_variants v ON a.id=v.asset_id WHERE a.id=$1 AND v.profile='image' AND v.recipe=1`,[id])
      for (const key of [row.original,row.variant]) {
        const hash = createHash('sha256')
        for await (const chunk of await storage.getObject(bucket,key)) hash.update(chunk)
        assert.deepEqual(hash.digest(),photos[i].sha)
      }
      assert.deepEqual(row.sha256,photos[i].sha)
      assert.deepEqual(row.output,photos[i].sha)
    }
  }
  console.log('Проверено филиалов:',branches.length,'фото и вариантов:',photos.length,'пар')
} finally { await pool.end() }
