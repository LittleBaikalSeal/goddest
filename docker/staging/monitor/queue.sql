-- Read the lease, not the age of a file that may have spent hours waiting behind other jobs.
WITH videos AS (
 SELECT state, attempts, updated_at, next_attempt_at, EXISTS (
   SELECT FROM pg_locks WHERE locktype='advisory' AND classid=81020 AND objid=13
     AND objsubid=2 AND granted AND pid=a.worker_pid) AS leased
 FROM media_assets a
 WHERE kind='video' AND requested_profiles=ARRAY['playback']
   AND upload_expires_at IS NULL AND state IN ('processing','failed')
)
SELECT count(*) FILTER (WHERE state='failed' AND attempts>=3),
 coalesce(extract(epoch FROM max(updated_at) FILTER (WHERE state='failed' AND attempts>=3))*1000000,0)::bigint,
 coalesce(max(greatest(1,extract(epoch FROM now()-updated_at))) FILTER (WHERE leased),0)::bigint,
 count(*) FILTER (WHERE state='processing' AND NOT leased),
 coalesce(max(extract(epoch FROM now()-next_attempt_at)) FILTER
   (WHERE state='processing' AND NOT leased AND next_attempt_at<=now()),0)::bigint
FROM videos;
