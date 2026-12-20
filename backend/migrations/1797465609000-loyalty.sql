-- Up Migration
LOCK TABLE loyalty_offer_services IN ACCESS EXCLUSIVE MODE;
DO $$
BEGIN
  IF EXISTS (SELECT FROM loyalty_offer_services) THEN
    RAISE EXCEPTION 'Unexpected loyalty links, review before migrating';
  END IF;
END $$;
DROP TABLE loyalty_offer_services;
ALTER TABLE loyalty_offers ADD COLUMN medical_code varchar(64) NOT NULL DEFAULT '';
ALTER TABLE loyalty_program
  ADD COLUMN cards jsonb NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(cards)='array'),
  ADD COLUMN referral jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(referral)='object'),
  ADD COLUMN details jsonb NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(details)='array');
