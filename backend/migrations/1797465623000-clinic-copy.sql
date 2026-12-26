-- Up Migration
-- Only the original editorial defaults. Preserve every manually edited field.
UPDATE equipment e SET title=x.title,
  tags=CASE WHEN cardinality(e.tags)=0 THEN x.tags ELSE e.tags END,
  effect=coalesce(nullif(e.effect,''),x.purpose)
FROM (VALUES
 ('velashape','VELASHAPE','ВелаШейп (VelaShape)','{}'::text[],''),
 ('clion','Клион Дот лазерная биоревитализация','Клион Дот','{"Лазерная биоревитализация"}','Применяется для лазерной биоревитализации.'),
 ('candela-single','Александритовый лазер Candela','Александритовый лазер (Candela)','{}',''),
 ('candela','Токопроводящие перчатки для микротоковой терапии','Токопроводящие перчатки БЭМ','{"Микротоковая терапия"}','Токопроводящие перчатки используются для микротоковой терапии.'),
 ('cortexil','Cortexil PRP','Плазмотерапия (Cortexil PRP)','{}',''),
 ('iplaser','Iplaser фотолечение','Фотолечение (IPLaser)','{"Фотолечение"}','Применяется для фотолечения кожи.'),
 ('rsl','RSL','РСЛ-скульптурирование (RSL)','{}',''),
 ('revixan','Revixan Duo Light','Ревиксан (Revixan Duo Light)','{"Светотерапия","Фотобиомодуляция"}','Применяется для фотобиомодуляции и фотодинамической терапии.'),
 ('spectrum','KN SPECTRUM','Фототерапия (KN Spectrum)','{}',''),
 ('inmode','InMode / Lumecca','Фотоомоложение (InMode / Lumecca)','{}',''),
 ('xingcet','Анализатор кожи лица XINGCET','Анализатор кожи лица (XINGCET)','{"Диагностика кожи"}','Используется для анализа состояния кожи лица.'),
 ('pacer','Pacer one','Диодный лазер (Pacer One)','{}','')
) AS x(slug,original,title,tags,purpose)
WHERE e.slug=x.slug AND e.title=x.original;

UPDATE loyalty_program SET referral=referral || jsonb_build_object(
 'registrationTitle','Регистрируйся и получи 3 000 баллов на карту лояльности',
 'registrationTerms','Акция действует при регистрации на официальном сайте. После регистрации участнику начисляются 3000 бонусных баллов. Начисленными баллами можно оплатить до 15% от стоимости любой процедуры или услуги из действующего прайс-листа. Срок действия подарочных баллов составляет 1 календарный месяц (30 дней) с момента их начисления, по истечении указанного срока неиспользованные баллы аннулируются.')
WHERE NOT referral ?| ARRAY['registrationTitle','registrationTerms'];
