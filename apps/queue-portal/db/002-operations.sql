ALTER TABLE portal_policy ADD COLUMN IF NOT EXISTS retention_days integer CHECK(retention_days>=1);
ALTER TABLE portal_policy ADD COLUMN IF NOT EXISTS backup_hours integer CHECK(backup_hours>=1);
ALTER TABLE portal_policy ADD COLUMN IF NOT EXISTS last_backup timestamptz;
ALTER TABLE portal_policy ADD COLUMN IF NOT EXISTS worker_seen timestamptz;
CREATE TABLE IF NOT EXISTS model_version(version text PRIMARY KEY,evaluation jsonb NOT NULL,evidence text NOT NULL,enabled boolean NOT NULL DEFAULT false);
CREATE UNIQUE INDEX IF NOT EXISTS one_enabled_model ON model_version(enabled) WHERE enabled;
CREATE TABLE IF NOT EXISTS prediction(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,request_id text NOT NULL REFERENCES request,at timestamptz NOT NULL DEFAULT now(),
 version text NOT NULL,priority text NOT NULL CHECK(priority IN ('HIGH','MEDIUM','LOW')),confidence numeric CHECK(confidence BETWEEN 0 AND 1),error_code text);
CREATE OR REPLACE FUNCTION business_hours_between(starting timestamptz, ending timestamptz) RETURNS numeric LANGUAGE sql STABLE AS $$
 SELECT coalesce(sum(greatest(0,extract(epoch FROM least(ending AT TIME ZONE 'Asia/Bangkok',day+p.closing*interval '1 hour')-greatest(starting AT TIME ZONE 'Asia/Bangkok',day+p.opening*interval '1 hour'))))/3600,0)
 FROM generate_series(date_trunc('day',starting AT TIME ZONE 'Asia/Bangkok'),date_trunc('day',ending AT TIME ZONE 'Asia/Bangkok'),interval '1 day') day CROSS JOIN portal_policy p
 WHERE extract(isodow FROM day)::int=ANY(p.weekdays) AND NOT EXISTS(SELECT 1 FROM master WHERE kind='holiday' AND active AND id=day::date::text)
$$;
