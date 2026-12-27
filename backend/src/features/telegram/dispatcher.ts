import { randomUUID } from 'node:crypto'
import { Composer, InlineKeyboard } from 'grammy'
import type { Pool } from 'pg'
import { accessStore, roleFor, type Member } from '../admin/access.js'
import type { AdminConfig } from '../admin/config.js'
import { handleStart } from './handlers/start.js'
import { adminMenu } from './keyboards/admin-menu.js'
import { employeeName, staffName } from '../../db/history.js'
import { warnOnce } from '../../logger.js'

const date = (d: Date) => d.toLocaleString('ru-RU', { timeZone: 'Europe/Ulyanovsk' }) + ' (Ульяновск)'
const identity = (m: Member) => [
  'Имя: ' + m.display_name,
  'Telegram: ' + (m.username ? '@' + m.username : 'без username'),
  'Telegram ID: ' + m.telegram_id,
].join('\n')
const stale = 'Запись недоступна, истекла или уже обработана.'
const back = () => new InlineKeyboard().text('← Назад', 'staff')

export function createDispatcher({ ownerIds, miniAppUrl }: Extract<AdminConfig, { mode: 'telegram' }>, pool: Pool) {
  const dispatcher = new Composer()
  const access = accessStore(pool, ownerIds)
  const limits = new Map<number, { count: number; until: number }>()
  const confirmations = new Map<number, { key: string; grant: string; until: number }>()

  dispatcher.use(async (ctx, next) => {
    if (ctx.chat?.type !== 'private' || !ctx.from || ctx.from.is_bot || ctx.chat.id !== ctx.from.id) return
    const now = Date.now()
    for (const [id, entry] of limits) if (entry.until <= now) limits.delete(id)
    const budget = limits.get(ctx.from.id) ?? { count: 0, until: now + 60_000 }
    limits.set(ctx.from.id, budget)
    if (++budget.count > 30) return warnOnce('telegram.rate_limited')
    await employeeName.run(staffName(ctx.from),next)
  })

  dispatcher.command('id', ctx => ctx.reply('Ваш Telegram ID: ' + ctx.from!.id))
  dispatcher.command('start', async ctx => {
    const user = ctx.from!
    const role = await roleFor(pool, ownerIds, user.id)
    if (role || !ctx.match) return handleStart(ctx, miniAppUrl, role)
    const request = await access.claim(ctx.match, user)
    if (!request) return ctx.reply(stale)
    const requestId = request.id
    await ctx.reply('Ваша заявка на доступ отправлена владельцу. Ожидайте подтверждения.').catch(deliveryFailure)
    for (const owner of ownerIds) await notify(owner).catch(deliveryFailure)

    async function notify(owner: number) {
      const current = await access.member(owner, requestId)
      if (!current || current.state !== 'pending') return
      const msg = await ctx.api.sendMessage(owner, 'Запрос на предоставление доступа\n\n' + identity(current), {
        reply_markup: decisions(current.id),
      })
      await access.remember(owner, current.id, msg.message_id)
    }
  })

  dispatcher.on('callback_query:data', async ctx => {
    const actor = ctx.from.id
    const data = ctx.callbackQuery.data
    const role = await roleFor(pool, ownerIds, actor)
    if (!role || (data !== 'home' && role !== 'owner')) {
      return ctx.answerCallbackQuery({ text: 'Доступ запрещён.', show_alert: true })
    }
    await ctx.answerCallbackQuery().catch(deliveryFailure)
    if (data === 'home') return handleStart(ctx, miniAppUrl, role)
    const list = /^(staff|requests)(?::(\d{1,6}))?$/.exec(data)
    if (list) {
      const pending = list[1] === 'requests'
      const offset = Number(list[2] ?? 0)
      const rows = await access.list(actor, pending, offset)
      const menu = new InlineKeyboard()
      const lines = pending ? ['Заявки и приглашения'] : [
        'Администраторы', ...[...ownerIds].map(id => 'Владелец · Telegram ID ' + id),
      ]
      for (const row of rows.slice(0,10)) {
        if (row.state === 'issued') {
          lines.push('Приглашение ' + row.id.slice(0,8) + ' от ' + row.created_by + ' до ' + date(row.expires_at))
          menu.text('Отменить ' + row.id.slice(0,8), 'cancel:' + row.id).row()
        } else if (!ownerIds.has(Number(row.telegram_id))) {
          menu.text((pending ? 'Заявка · ' : 'Администратор · ') + row.display_name.slice(0,28) + ' · ' + row.telegram_id, 'view:' + row.id).row()
        }
      }
      if (!rows.length) lines.push(pending ? 'Нет открытых заявок и приглашений.' : 'Сотрудники пока не добавлены.')
      if (offset > 0) menu.text('Предыдущие', list[1] + ':' + Math.max(0,offset-10))
      if (rows.length > 10) menu.text('Следующие', list[1] + ':' + (offset+10))
      if (offset > 0 || rows.length > 10) menu.row()
      if (!pending) menu.text('➕ Добавить администратора','add').row().text('📩 Заявки и приглашения','requests').row()
      menu.text('← Назад',pending?'staff':'home')
      return ctx.reply(lines.join('\n'), { reply_markup: menu })
    }
    if (data === 'add') {
      const invitation = await access.invite(actor)
      const link = 'https://t.me/' + ctx.me.username + '?start=' + invitation.token
      return ctx.reply('Перешлите ссылку одному сотруднику. Она действует 24 часа. Доступ потребует подтверждения.\n\n' + link, {
        link_preview_options: { is_disabled: true },
        reply_markup: new InlineKeyboard().text('Отменить приглашение','cancel:' + invitation.id).row().text('← Назад','staff'),
      })
    }
    const match = /^(cancel|view|approve|reject|revoke|confirm):([a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})$/.exec(data)
    if (!match) return ctx.reply('Это действие недоступно. Откройте /start.')
    const [, action, id] = match
    if (action === 'cancel') {
      if (!await access.cancel(actor,id)) return ctx.reply(stale)
      await ctx.editMessageReplyMarkup().catch(deliveryFailure)
      return ctx.reply('Приглашение отменено.', { reply_markup: back() })
    }
    if (action === 'confirm') {
      const check = confirmations.get(actor)
      if (!check || check.key !== id || check.until <= Date.now()) return ctx.reply(stale)
      confirmations.delete(actor)
      const member = await access.revoke(actor,check.grant)
      if (!member) return ctx.reply(stale)
      await ctx.editMessageReplyMarkup().catch(deliveryFailure)
      await ctx.api.sendMessage(member.telegram_id,'Доступ к панели управления отозван.').catch(deliveryFailure)
      return ctx.reply('Доступ отозван.', { reply_markup: back() })
    }
    if (action === 'view' || action === 'revoke') {
      const member = await access.member(actor,id)
      if (!member || ownerIds.has(Number(member.telegram_id))) return ctx.reply(stale)
      if (member.state === 'pending') {
        if (action !== 'view') return ctx.reply(stale)
        const msg = await ctx.reply('Запрос на предоставление доступа\n\n' + identity(member), { reply_markup: decisions(id) })
        return access.remember(actor,id,msg.message_id)
      }
      if (action === 'revoke') {
        const key = randomUUID()
        confirmations.set(actor, { key, grant: id, until: Date.now()+120_000 })
        return ctx.reply('Отозвать доступ?\n' + identity(member), {
          reply_markup: new InlineKeyboard().text('Да, отозвать','confirm:' + key).row().text('← Назад','staff'),
        })
      }
      return ctx.reply('Администратор\n' + identity(member) + '\nДоступ предоставлен ' + date(member.decided_at) +
        '\nВладелец · ' + member.decided_by, {
        reply_markup: new InlineKeyboard().text('Отозвать доступ','revoke:' + id).row().text('← Назад','staff'),
      })
    }
    const approve = action === 'approve'
    const member = await access.decide(actor,id,approve)
    if (!member) return ctx.reply(stale)
    const result = approve ? 'Доступ предоставлен.' : 'Заявка отклонена.'
    for (const notice of await access.notifications(actor,id)) {
      await ctx.api.editMessageText(notice.owner_id, Number(notice.message_id), result + '\n' + identity(member)).catch(deliveryFailure)
    }
    await ctx.api.sendMessage(member.telegram_id, approve
      ? '✅ Вы добавлены в администраторы клиники „Богиня“.'
      : 'Заявка на предоставление доступа отклонена.',
    approve ? { reply_markup: adminMenu(miniAppUrl,false) } : {}).catch(deliveryFailure)
    return ctx.reply(result, { reply_markup: back() })
  })
  return dispatcher
}

function decisions(id: string) {
  return new InlineKeyboard().text('✅ Подтвердить','approve:' + id).text('❌ Отклонить','reject:' + id)
}

function deliveryFailure() {
  warnOnce('telegram.delivery_failed')
}
