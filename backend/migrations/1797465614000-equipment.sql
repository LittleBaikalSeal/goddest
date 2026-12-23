-- Up Migration
ALTER TABLE services ADD COLUMN characteristics jsonb NOT NULL DEFAULT '[]'
  CHECK (jsonb_typeof(characteristics)='array' AND jsonb_array_length(characteristics)<=8);

CREATE TABLE equipment (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  title text NOT NULL,
  position integer NOT NULL UNIQUE CHECK (position >= 0),
  tags text[] NOT NULL DEFAULT '{}' CHECK (cardinality(tags) <= 3),
  effect text NOT NULL DEFAULT '' CHECK (length(effect) <= 280),
  updated_at timestamptz NOT NULL DEFAULT now(),
  revision uuid NOT NULL DEFAULT gen_random_uuid()
);
CREATE TRIGGER revision BEFORE UPDATE ON equipment
  FOR EACH ROW EXECUTE FUNCTION maintain_revision();

CREATE TABLE equipment_services (
  equipment_id uuid NOT NULL REFERENCES equipment(id) ON DELETE CASCADE,
  service_id uuid NOT NULL REFERENCES services(id),
  PRIMARY KEY (equipment_id,service_id)
);
CREATE INDEX ON equipment_services(service_id);
CREATE TRIGGER parent_revision AFTER INSERT OR UPDATE OR DELETE ON equipment_services
  FOR EACH ROW EXECUTE FUNCTION touch_owner('equipment','equipment_id');
GRANT SELECT, UPDATE ON equipment TO goddess_app;
GRANT SELECT, INSERT, DELETE ON equipment_services TO goddess_app;

-- Scenes and initial neodymium copy from Figma zCVCJk7iBB9LgkXGqLYNEE.
-- Clinic sources, relative to https://богиня73.рф/uslugi/ (2026-12-23).
INSERT INTO equipment(position,slug,title,tags,effect) VALUES
  (0,'neodymium','Неодимовый лазер','{Омоложение,Премиальность,Новинка}','Аппаратное омоложение и восстановление молодости кожи.'),
  -- apparatnaya-kosmetologiya/vela-shape/
  (1,'velashape','VELASHAPE','{Вакуум,Радиоволны,ИК-излучение}','Вакуумно-роликовый массаж с прогревом тканей направлен на уменьшение отёчности и проявлений целлюлита.'),
  -- massazh/spa/spa-programma-dlya-volos-s-aroma-dugoj/
  (2,'aroma','Арома-дуга','{СПА,Аквамедитация,Уход за головой}','Аквамедитация под тёплыми струями воды помогает расслабиться.'),
  (3,'clion','Клион Дот лазерная биоревитализация','{}',''),
  -- lazernaya-epilyatsiya/aleksandritovyj-lazer/
  (4,'candela-single','Александритовый лазер Candela','{Лазерная эпиляция}','Александритовый лазер применяют для удаления тёмных волос на светлой коже.'),
  (5,'candela','Александритовый лазер Candela','{}',''),
  -- inekczionnaya-kosmetologiya/plazmoterapiya/
  (6,'cortexil','Cortexil PRP','{Плазмотерапия,PRP}','Обогащённая тромбоцитами плазма используется для восстановления тканей.'),
  (7,'iplaser','Iplaser фотолечение','{}',''),
  -- apparatnaya-kosmetologiya/apparatnyj-massazh-beautylizer/
  (8,'rsl','RSL','{Виброкомпрессия,Массаж,LED}','RSL-скульптурирование сочетает массаж и световое воздействие для улучшения тонуса кожи.'),
  (9,'revixan','Revixan Duo Light','{}',''),
  -- apparatnaya-kosmetologiya/spa-kapsula/
  (10,'spa','СПА капсула','{СПА,30 минут}','Тепло в капсуле помогает расслабиться и снять мышечное напряжение.'),
  -- apparatnaya-kosmetologiya/fotoomolozhenie-i-fotolechenie-lumecca/
  (11,'spectrum','KN SPECTRUM','{BPL,Импульсный свет}','При фототерапии аппарат объединяет два спектра света в одной вспышке.'),
  -- apparatnaya-kosmetologiya/fotoomolozhenie-i-fotolechenie-lumecca/
  (12,'inmode','InMode / Lumecca','{IPL,Фотоомоложение}','Световые импульсы применяют для коррекции пигментации и сосудистых изменений кожи.'),
  (13,'xingcet','Анализатор кожи лица XINGCET','{}',''),
  -- lazernaya-epilyatsiya/diodnaya/
  (14,'pacer','Pacer one','{Диодный лазер,Эпиляция}','Лазер воздействует на волосяные фолликулы для удаления нежелательных волос.');

-- The existing catalogue can be empty in a fresh installation.
INSERT INTO equipment_services(equipment_id,service_id)
SELECT e.id,s.id FROM (VALUES
  ('velashape','hardware'),
  ('velashape','body-contouring'),
  ('aroma','spa'),
  ('candela-single','hair-removal'),
  ('cortexil','injections'),
  ('cortexil','acne'),
  ('rsl','hardware'),
  ('rsl','body-contouring'),
  ('spa','spa'),
  ('spa','hardware'),
  ('spectrum','hardware'),
  ('inmode','hardware'),
  ('inmode','acne'),
  ('pacer','hair-removal')
) link(machine,service)
JOIN equipment e ON e.slug=link.machine
JOIN services s ON s.slug=link.service;
INSERT INTO admin_audit(actor,request_id,action,entity,entity_id,new_revision,changes)
SELECT 'system',gen_random_uuid(),'equipment.import','equipment',id,revision,
  '{"fields":["title","tags","effect","services"]}'::jsonb FROM equipment;

-- https://богиня73.рф/uslugi/korrekciya-figury/ — fill only the verified blank record.
WITH changed AS (
  UPDATE services s SET
    characteristics='[{"name": "Зона воздействия", "value": "Тело"}, {"name": "Продолжительность", "value": "30–60 минут"}, {"name": "Процедуры", "value": "Массаж, обёртывания, аппаратные процедуры по телу"}, {"name": "Метод", "value": "Безоперационный"}, {"name": "Подбор программы", "value": "Индивидуально"}]',
    description='В клинике «Богиня» для коррекции контуров тела применяют ручной массаж, обёртывания и аппаратные методики. Специалист подбирает программу с учётом состояния здоровья, возраста и типа кожи.'
  FROM services prior WHERE s.id=prior.id AND s.id='8cbd5d0c-9490-41a4-ae75-677075e2dcdf'
    AND s.slug='body-contouring' AND s.title='Коррекция фигуры'
    AND s.description='' AND s.details='[]'::jsonb AND s.characteristics='[]'::jsonb
  RETURNING s.id,s.revision,prior.revision AS old_revision
)
INSERT INTO admin_audit(actor,request_id,action,entity,entity_id,old_revision,new_revision,changes)
SELECT 'system',gen_random_uuid(),'services.import','services',id,old_revision,revision,
  '{"fields":["description","characteristics"]}'::jsonb FROM changed;
