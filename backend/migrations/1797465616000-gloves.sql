-- Up Migration
-- Clinic clarification on 2026-12-23. Keep the existing route and illustration.
WITH changed AS (
  UPDATE equipment e SET title='Токопроводящие перчатки для микротоковой терапии'
  FROM equipment prior
  WHERE e.id=prior.id AND e.slug='candela' AND e.title='Александритовый лазер Candela'
  RETURNING e.id,e.revision,prior.revision AS old_revision
)
INSERT INTO admin_audit(actor,request_id,action,entity,entity_id,old_revision,new_revision,changes)
SELECT 'system',gen_random_uuid(),'equipment.update','equipment',id,old_revision,revision,
  '{"fields":["title"]}'::jsonb FROM changed;
