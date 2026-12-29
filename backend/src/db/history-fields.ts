import type { PoolClient } from 'pg'

// Only these projections may be compared. Text fingerprints and media references never leave the transaction.
type Mode = 'value' | 'fact' | 'media' | 'reference' | 'links' | 'prices'
type Field = { sql: string; label: string; mode: Mode }
const field = (sql:string, label:string, mode:Mode='value'):Field => ({sql,label,mode})
const fact = (sql:string,label:string) => field('md5(('+sql+')::text)',label,'fact')
const media = (sql:string,label='Фотография') => field(sql,label,'media')
const reference = (label:string, table:string, key:string, name='n.title') =>
  field(`(SELECT jsonb_build_array(n.id,${name}) FROM ${table} n WHERE n.id=t.${key})`,label,'reference')
const links = (label:string, from:string, name='n.title', order='n.id', key='n.id') =>
  field(`(SELECT jsonb_agg(jsonb_build_array(${key},${name}) ORDER BY ${order}, n.id) FROM ${from})`,label,'links')
const services = (key:string, ordered=false) => links('Услуги',
  `${key}_services l JOIN services n ON n.id=l.service_id WHERE l.${key}_id=t.id`,'n.title',ordered?'l.position':'n.id')
const specialistName = "concat_ws(' ',n.surname,n.given)"
const branchName = "coalesce(n.name,'Филиал без названия')"
const category = reference('Тематика работы','work_categories','category_id')
const position = field('t.position','Порядок показа')
const status = field('t.status','Статус')
const title = field('t.title','Название')
const description = fact('t.description','Описание')
const cardTitle = field('t.card_title','Название на карточке')
const common = { title, position, status }
const image = media('t.image_id')
const hero = media('t.hero_image_id','Главная фотография')
const poster = media('t.video_cover_id','Обложка видео')
const amount = field('t.amount','Стоимость')
const medical = fact('t.medical_code','Код услуги')
const video = "coalesce(v.asset_id::text,md5(v.vk_video::text))"
const clip = `(SELECT ${video} FROM videos v WHERE v.id=t.video_id)`
const placements = (owner:'service'|'equipment') => ({
  videos:media(`(SELECT array_agg(md5(ROW(l.video_id,l.title,l.description,l.published_at)::text)
    ORDER BY l.position,l.video_id) FROM ${owner}_videos l WHERE l.${owner}_id=t.id)`,'Видео'),
  covers:media(`(SELECT array_agg(video_id::text || ':' || video_cover_id::text ORDER BY video_id)
    FROM ${owner}_videos WHERE ${owner}_id=t.id AND video_cover_id IS NOT NULL)`,'Обложки видео'),
})
const servicesFields = {
  ...placements('service'),
  catalogueSource:reference('Позиция слайда','price_items','catalogue_price_item_id'),
  catalogueTitle:field('t.catalogue_title','Название слайда'), catalogueImage:media('t.catalogue_image_id','Фото слайда'),
  ...common, cardTitle, description, medical, hero,
  summary:fact('t.summary','Краткое описание'), card:media('t.card_image_id','Фото карточки'),
  features:fact('t.characteristics','Характеристики'), details:fact('t.details','Дополнительные блоки'),
  showPrice:field('t.show_price','Показывать стоимость'),
  home:field('t.home_position','На главной'), catalogue:field('t.catalogue_position','В каталоге'),
  menu:field('t.menu_position','В выпадающем меню'),
  people:links('Специалисты','service_specialists l JOIN specialists n ON n.id=l.specialist_id WHERE l.service_id=t.id',specialistName,'l.position'),
  equipment:links('Аппараты','equipment_services l JOIN equipment n ON n.id=l.equipment_id WHERE l.service_id=t.id'),
  items:links('Позиции прайса','service_price_items l JOIN price_items n ON n.id=l.price_item_id WHERE l.service_id=t.id','n.title','l.position'),
  categories:links('Категории прайса','service_price_categories l JOIN price_categories n ON n.id=l.category_id WHERE l.service_id=t.id','n.title','l.position'),
  hidden:links('Скрытые категории в меню','service_price_categories l JOIN price_categories n ON n.id=l.category_id WHERE l.service_id=t.id AND NOT l.show_in_menu'),
}
const sources:Record<string,{table:string; fields:Record<string,Field>}> = {
  services:{table:'services',fields:servicesFields},
  service_categories:{table:'service_categories',fields:{...common,
    parent:reference('Основная категория','service_categories','parent_id')}},
  price_categories:{table:'price_categories',fields:{...common,image,
    parent:reference('Основная категория','price_categories','parent_id')}},
  price_items:{table:'price_items',fields:{...common,image,description,medical,
    people:links('Специалисты','price_item_specialists l JOIN specialists n ON n.id=l.specialist_id WHERE l.price_item_id=t.id',specialistName,'l.position'),
    duration:field('t.duration_min','Длительность'), fresh:field('t.is_new','Новинка'),
    kind:field('t.price_kind','Тип стоимости'),
    options:field(`(SELECT jsonb_agg(jsonb_build_object('amount',amount,'max',amount_max,'old',old_amount,'label',label)
      ORDER BY position) FROM price_item_options WHERE price_item_id=t.id)`,'Варианты цен','prices'),
    categories:links('Категории прайса','price_item_categories l JOIN price_categories n ON n.id=l.category_id WHERE l.price_item_id=t.id',
      "n.title || ' (порядок показа — ' || l.position || ')'",'l.position',"n.id::text || ':' || l.position")}},
  specialist:{table:'specialists',fields:{status,position,description,
    title:field("concat_ws(' ',t.surname,t.given)",'Имя и фамилия'),
    practice:field('t.practice_start_year','Год начала практики'), doctor:field('t.is_doctor','Врач'),
    photo:media('t.portrait_id'), framing:fact('ROW(t.portrait_width,t.face_center,t.home_portrait,t.portrait_placements)','Кадрирование портрета'),
    video:media(`coalesce(md5(t.vk_video::text),${clip})`,'Видеовизитка'),poster,
    diplomas:media('(SELECT array_agg(asset_id ORDER BY position) FROM specialist_diplomas WHERE specialist_id=t.id)','Дипломы'),
    tags:links('Специализации','specialist_specializations l JOIN specializations n ON n.id=l.specialization_id WHERE l.specialist_id=t.id','n.title','l.position'),
    branches:links('Филиалы','specialist_branches l JOIN branches n ON n.id=l.branch_id WHERE l.specialist_id=t.id',branchName,'l.position')}},
  specialization:{table:'specializations',fields:{title,position}},
  equipment:{table:'equipment',fields:{title,services:services('equipment'),
    tags:fact('t.tags','Характеристики'),effect:fact('t.effect','Эффект'),
    articles:links('Статьи','equipment_articles l JOIN articles n ON n.id=l.article_id WHERE l.equipment_id=t.id'),
    ...placements('equipment')}},
  works:{table:'works',fields:{...common,description,category,services:services('work',true),
    before:media("(SELECT asset_id FROM work_photos WHERE work_id=t.id AND side='before')",'Фото до'),
    after:media("(SELECT asset_id FROM work_photos WHERE work_id=t.id AND side='after')",'Фото после'),
    alignment:fact('(SELECT jsonb_agg(transform ORDER BY side) FROM work_photos WHERE work_id=t.id)','Совмещение фотографий')}},
  reviews:{table:'reviews',fields:{status,services:services('review'),poster,
    branch:reference('Филиал','branches','branch_id',branchName),
    review:fact('t.body','Текст отзыва'),author:fact('t.author','Подпись автора'),rating:fact('t.rating','Оценка'),
    pin:field('t.pin_position','Место закрепления'),provider:fact('t.manual_provider','Источник'),
    date:fact('ROW(t.date_label,t.reviewed_at)','Дата отзыва'),
    people:links('Специалисты','review_specialists l JOIN specialists n ON n.id=l.specialist_id WHERE l.review_id=t.id',specialistName),
    photos:media("(SELECT array_agg(asset_id ORDER BY position) FROM review_media WHERE review_id=t.id AND kind='photo')",'Фотографии'),
    video:media("coalesce(md5(t.vk_video::text),(SELECT asset_id::text FROM review_media WHERE review_id=t.id AND kind='video'))",'Видео')}},
  review_sources:{table:'review_sources',fields:{
    title:field(`(CASE t.provider WHEN 'yandex' THEN 'Яндекс Карты' ELSE '2ГИС' END) || ' · ' || (SELECT ${branchName} FROM branches n WHERE n.id=t.branch_id)`,'Источник'),
    enabled:field('t.enabled','Получать отзывы')}},
  promotions:{table:'promotions',fields:{services:services('promotion',true),...common,description,amount,cardTitle,image,hero,
    oldAmount:field('t.old_amount','Старая цена'),
    start:field("to_char(t.starts_at AT TIME ZONE 'Europe/Ulyanovsk','DD.MM.YYYY')",'Начало акции'),
    end:field("to_char((t.ends_at AT TIME ZONE 'Europe/Ulyanovsk')::date-1,'DD.MM.YYYY')",'Последний день акции')}},
  articles:{table:'articles',fields:{...common,image,services:services('article'),
    summary:fact('t.summary','Краткое описание'),cover:media('t.cover_id','Обложка статьи'),
    author:reference('Автор','specialists','author_id',specialistName),
    date:field("to_char(t.published_at AT TIME ZONE 'Europe/Ulyanovsk','DD.MM.YYYY')",'Дата публикации'),
    pinned:field('t.pinned','Закрепление'),video:media(clip,'Главное видео'),
    poster:media('(SELECT cover_id FROM videos WHERE id=t.video_id)','Обложка видео'),
    blocks:fact('(SELECT jsonb_agg(ROW(kind,payload) ORDER BY position) FROM article_blocks WHERE article_id=t.id)','Содержание статьи'),
    photos:media('(SELECT array_agg(image_id ORDER BY position) FROM article_blocks WHERE article_id=t.id AND image_id IS NOT NULL)','Фотографии в статье'),
    videos:media(`(SELECT array_agg(${video} ORDER BY l.position) FROM article_blocks l JOIN videos v ON v.id=l.video_id WHERE l.article_id=t.id)`,'Видео в статье'),
    covers:media(`(SELECT array_agg(video_id::text || ':' || video_cover_id::text ORDER BY position)
      FROM article_blocks WHERE article_id=t.id AND video_cover_id IS NOT NULL)`,'Обложки видео в статье')}},
  loyalty_program:{table:'loyalty_program',fields:{title,status,image,description,
    cards:fact('t.cards','Карты'),referral:fact('t.referral','Приглашение друзей и подарок за регистрацию'),
    details:fact('t.details','Условия программы')}},
  loyalty_offers:{table:'loyalty_offers',fields:{...common,image,description,medical,
    points:field('t.points','Стоимость в баллах'),conditions:fact('t.conditions','Условия')}},
  product:{table:'products',fields:{...common,image,amount,url:fact('t.url','Ссылка на магазин')}},
  branch:{table:'branches',fields:{title:field('t.name','Название'),status,position,
    address:fact('t.address','Адрес'),phone:fact('ROW(t.phone,t.extra_phones)','Телефоны'),
    map:fact('ROW(t.map_url,t.map_oid,t.latitude,t.longitude)','Карта и координаты'),
    messengers:fact('ROW(t.max_url,t.telegram_url,t.whatsapp_url)','Мессенджеры'),
    hours:fact('ROW(t.timezone,t.hours)','График работы'),slug:fact('t.slug','Адрес страницы'),
    entrance:fact('t.entrance','Вход'),directions:fact('t.directions','Как добраться'),
    photos:media('(SELECT array_agg(asset_id ORDER BY position) FROM branch_media WHERE branch_id=t.id)','Фотографии')}},
  adminAccess:{table:'admin_invitations',fields:{title:field('t.display_name','Сотрудник')}},
}

export type Comparison = {entity:string; values:Record<string,unknown>}
export function fieldsFor(entity:string) {
  return Object.hasOwn(sources,entity) ? sources[entity].fields : undefined
}

// Call only after locking the root row and checking its revision.
export async function auditState(db:PoolClient, entity:string, id:string):Promise<Comparison> {
  const fields = fieldsFor(entity)
  if (!fields) throw new Error('Unsupported audit entity')
  const projection = Object.entries(fields).map(([key,f])=>`${f.sql} AS "${key}"`).join(',')
  const {rows:[values]} = await db.query(`SELECT ${projection} FROM ${sources[entity].table} t WHERE t.id=$1`,[id])
  if (!values) throw new Error('Missing audit entity')
  return {entity,values}
}
