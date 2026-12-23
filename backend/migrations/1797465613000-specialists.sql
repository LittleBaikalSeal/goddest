-- Up Migration
ALTER TABLE specialists
  ADD COLUMN practice_start_year smallint CHECK (practice_start_year BETWEEN 1900 AND EXTRACT(YEAR FROM CURRENT_DATE)),
  ADD COLUMN practice_source text CHECK (practice_source IS NULL OR practice_start_year IS NOT NULL),
  ADD COLUMN is_doctor boolean NOT NULL DEFAULT false;

CREATE TABLE specialist_diplomas (
  specialist_id uuid NOT NULL REFERENCES specialists(id) ON DELETE CASCADE,
  asset_id uuid NOT NULL REFERENCES media_assets(id),
  position integer NOT NULL CHECK (position >= 0),
  PRIMARY KEY (specialist_id,asset_id),
  UNIQUE (specialist_id,position)
);
CREATE INDEX ON specialist_diplomas(asset_id);
CREATE TRIGGER check_asset_id BEFORE INSERT OR UPDATE ON specialist_diplomas
  FOR EACH ROW EXECUTE FUNCTION check_media_ref('asset_id','image');
CREATE TRIGGER parent_revision AFTER INSERT OR UPDATE OR DELETE ON specialist_diplomas
  FOR EACH ROW EXECUTE FUNCTION touch_owner('specialists','specialist_id');
GRANT SELECT, INSERT, UPDATE, DELETE ON specialist_diplomas TO goddess_app;

-- Exact UUID and full name must match the 2026-12-23 clinic snapshot.
-- Correct only known role mismatches. Leave later editorial changes untouched.
DO $$
DECLARE
  item record;
  request uuid := gen_random_uuid();
  changed_fields text[];
BEGIN
  FOR item IN
    SELECT s.id,s.revision,x.years,x.doctor,x.replace_from,x.replace_with
    FROM (VALUES
      ('c8df93f1-8680-4614-ba8b-ae848d681d5e','Якубовская Марьям Маратовна',18,true,NULL,NULL),
      ('32487652-ab61-4a0d-b07e-46478c27a970','Красноярская Юлия Сергеевна',5,true,NULL,NULL),
      ('76473d9f-d2f8-4c5b-8cf0-353461b3f0ec','Курова Оксана Валерьевна',18,true,
        ARRAY['Дерматолог','Косметолог'],ARRAY['Врач-косметолог','Дерматолог']),
      ('563685b3-996d-4db5-be9d-a831f369fe14','Тегерлина Виктория Витальевна',9,false,NULL,NULL),
      ('9cf0fdf7-a093-4e6d-94be-4f4926df0baa','Благовская Юлия Викторовна',9,true,NULL,NULL),
      ('d1230ebc-217b-4e43-824f-b404467c4ed6','Бизяева Диана Валерьевна',4,true,NULL,NULL),
      ('1b320c72-f667-4c40-a045-fc2452b8fa01','Мухаметжанова Гузель Галимзановна',20,false,NULL,NULL),
      ('8dc0fe00-1f0f-482c-89b7-7d82f3204ada','Позднякова Асия Ринатовна',15,false,NULL,NULL),
      ('b543e5dc-5da5-4ebd-a9fb-db95684cd7bd','Бугор Нина Васильевна',36,false,NULL,NULL),
      ('74848756-5b30-4f9d-8881-28299a2510de','Бруква Светлана Александровна',7,false,NULL,NULL),
      ('919c4e2a-5799-4ac4-866b-8dd3765dad43','Хасянова Алсу Ильдусовна',24,false,
        ARRAY['Медицинская сестра'],ARRAY['Косметолог-эстетист']),
      ('6b83c32f-5c26-403a-b7b1-756a8b2d5715','Глушенкова Юлия Вячеславовна',4,false,
        ARRAY['Косметолог-эстетист'],ARRAY['Медицинская сестра']),
      ('505bb1bb-b96e-42ce-83c3-f504338fbf7c','Мударисова Алсу Хабибуллаевна',8,false,
        ARRAY['Косметолог-эстетист'],ARRAY['Косметолог-эстетист','Медицинская сестра'])
    ) AS x(id,full_name,years,doctor,replace_from,replace_with)
    JOIN specialists s ON s.id=x.id::uuid AND s.surname||' '||s.given=x.full_name
  LOOP
    UPDATE specialists SET practice_start_year=2026-item.years, is_doctor=item.doctor,
      practice_source='https://xn--73-9kciz4ae3l.xn--p1ai/spetsialisty/ · 23.12.2026 · расчёт по стажу '||item.years
      WHERE id=item.id;
    changed_fields := ARRAY['practiceStartYear','practiceSource','isDoctor'];
    IF item.replace_from IS NOT NULL AND item.replace_from = ARRAY(
      SELECT t.title FROM specialist_specializations l JOIN specializations t ON t.id=l.specialization_id
      WHERE l.specialist_id=item.id ORDER BY l.position
    ) AND (SELECT count(*) FROM specializations WHERE title=ANY(item.replace_with))=cardinality(item.replace_with) THEN
      DELETE FROM specialist_specializations WHERE specialist_id=item.id;
      INSERT INTO specialist_specializations(specialist_id,specialization_id,position)
        SELECT item.id,t.id,array_position(item.replace_with,t.title)-1 FROM specializations t
        WHERE t.title=ANY(item.replace_with);
      changed_fields := changed_fields || ARRAY['specializationIds'];
    END IF;
    INSERT INTO admin_audit(actor,request_id,action,entity,entity_id,old_revision,new_revision,changes)
      SELECT 'system',request,'specialist.import','specialist',id,item.revision,revision,
        jsonb_build_object('fields',changed_fields) FROM specialists WHERE id=item.id;
  END LOOP;
END $$;
