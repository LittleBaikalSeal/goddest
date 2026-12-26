-- Up Migration
-- Preserve provenance through edits, independently from scheduled platform imports.
ALTER TABLE reviews ADD COLUMN clinic_key bytea UNIQUE
  CHECK (clinic_key IS NULL OR (octet_length(clinic_key)=32 AND manual_provider='manual'
    AND source_id IS NULL AND demo_key IS NULL));
