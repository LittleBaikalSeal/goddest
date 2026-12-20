-- Up Migration
-- The two existing desktop conditions live in details.
UPDATE loyalty_program
SET referral = referral - ARRAY['mobileTitle', 'mobileText', 'mobileExpires']
WHERE referral ?| ARRAY['mobileTitle', 'mobileText', 'mobileExpires'];
ALTER TABLE loyalty_program DROP COLUMN terms;
