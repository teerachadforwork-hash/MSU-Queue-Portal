CREATE TABLE IF NOT EXISTS directory (
 id text PRIMARY KEY, name text NOT NULL, department text NOT NULL, faculty text NOT NULL,
 email text NOT NULL, phone text NOT NULL, role text NOT NULL CHECK(role IN ('USER','ADMIN')),
 permissions text[] NOT NULL DEFAULT '{}', active boolean NOT NULL DEFAULT true, available boolean NOT NULL DEFAULT true
);
CREATE TABLE IF NOT EXISTS master (
 kind text NOT NULL, id text NOT NULL, name text NOT NULL, parent text, active boolean NOT NULL DEFAULT true,
 PRIMARY KEY(kind,id)
);
ALTER TABLE directory ADD COLUMN IF NOT EXISTS staff_group text NOT NULL DEFAULT 'ALL'
 CHECK (staff_group IN ('GENERAL','TECH','ALL'));
INSERT INTO master(kind,id,name) VALUES
 ('categoryGroup','CG-GENERAL','งานสนับสนุนทั่วไป'),
 ('categoryGroup','CG-TECH','งานเทคนิคและบั๊กระบบ') ON CONFLICT DO NOTHING;
UPDATE master SET parent=CASE WHEN id IN ('C02','C03','C04','C07','C09','C10') THEN 'CG-TECH' ELSE 'CG-GENERAL' END
 WHERE kind='category' AND parent IS NULL;
CREATE TABLE IF NOT EXISTS service (
 id text PRIMARY KEY, name text NOT NULL, group_id text NOT NULL, description text NOT NULL DEFAULT '',
 url text NOT NULL DEFAULT '', scope text NOT NULL DEFAULT '', active boolean NOT NULL DEFAULT false,
 categories text[] NOT NULL, sla_hours jsonb NOT NULL DEFAULT '{}'
);
CREATE TABLE IF NOT EXISTS assignment (
 staff text REFERENCES directory, service text REFERENCES service, primary_staff boolean NOT NULL, PRIMARY KEY(staff,service)
);
CREATE TABLE IF NOT EXISTS portal_policy (
 id boolean PRIMARY KEY DEFAULT true CHECK(id), aging_hours int NOT NULL DEFAULT 72 CHECK(aging_hours>0),
 soon_hours int NOT NULL DEFAULT 8 CHECK(soon_hours>0), sla_hours jsonb NOT NULL DEFAULT '{"HIGH":8,"MEDIUM":16,"LOW":24}',
 opening int NOT NULL DEFAULT 8, closing int NOT NULL DEFAULT 17, weekdays int[] NOT NULL DEFAULT '{1,2,3,4,5}',
 file_mb int NOT NULL DEFAULT 5, file_types text[] NOT NULL DEFAULT '{pdf,png,jpg}', prefer_primary boolean NOT NULL DEFAULT true,
 CHECK (opening>=0 AND closing<=24 AND opening<closing AND cardinality(weekdays)>0)
);
INSERT INTO portal_policy(id) VALUES(true) ON CONFLICT DO NOTHING;
CREATE TABLE IF NOT EXISTS sessions (
 digest text PRIMARY KEY, employee text NOT NULL REFERENCES directory, expires timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_expiry ON sessions(expires);
CREATE SEQUENCE IF NOT EXISTS request_serial;
CREATE TABLE IF NOT EXISTS request (
 id text PRIMARY KEY, form_key uuid NOT NULL, owner_id text NOT NULL REFERENCES directory, staff_id text NOT NULL REFERENCES directory,
 service_id text NOT NULL REFERENCES service, category_id text NOT NULL, subject text NOT NULL, description text NOT NULL,
 entered timestamptz NOT NULL DEFAULT now(), fiscal int NOT NULL, quarter int NOT NULL CHECK(quarter BETWEEN 1 AND 4),
 priority text NOT NULL CHECK(priority IN ('HIGH','MEDIUM','LOW')),
 status text NOT NULL CHECK(status IN ('PENDING','ACCEPTED','IN_PROGRESS','COMPLETED','CANCELLED','OUT_OF_SCOPE')),
 faculty text NOT NULL, faculty_name text NOT NULL, faculty_group text NOT NULL, department text NOT NULL, department_name text NOT NULL, requester text NOT NULL,
 accepted timestamptz, finished timestamptz, finish_fiscal int, deadline timestamptz NOT NULL, paused timestamptz,
 follow_date date, follow_result text, extension_hours int, extension_reason text,
 resolution text, reason text, acknowledged timestamptz, original text REFERENCES request, version int NOT NULL DEFAULT 1,
 UNIQUE(owner_id,form_key)
);
CREATE INDEX IF NOT EXISTS request_queue ON request(staff_id,priority,entered) WHERE status='PENDING';
ALTER TABLE request ADD COLUMN IF NOT EXISTS contact_email text NOT NULL DEFAULT '';
ALTER TABLE request ADD COLUMN IF NOT EXISTS contact_phone text NOT NULL DEFAULT '';
ALTER TABLE request ADD COLUMN IF NOT EXISTS category_group text;
UPDATE request r SET contact_email=coalesce(nullif(r.contact_email,''),d.email),
 contact_phone=coalesce(nullif(r.contact_phone,''),d.phone)
 FROM directory d WHERE r.owner_id=d.id AND (r.contact_email='' OR r.contact_phone='');
UPDATE request r SET category_group=coalesce(
 (SELECT parent FROM master WHERE kind='category' AND id=r.category_id),'CG-GENERAL')
 WHERE r.category_group IS NULL;
ALTER TABLE request ALTER COLUMN category_group SET DEFAULT 'CG-GENERAL', ALTER COLUMN category_group SET NOT NULL;
CREATE INDEX IF NOT EXISTS request_category_group ON request(category_group,status);
CREATE INDEX IF NOT EXISTS request_owner ON request(owner_id,fiscal,entered DESC);
CREATE INDEX IF NOT EXISTS request_scope ON request(service_id,staff_id,fiscal,status);
CREATE TABLE IF NOT EXISTS event (
 seq bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, request_id text REFERENCES request, at timestamptz NOT NULL DEFAULT now(),
 actor text NOT NULL, action text NOT NULL, detail text NOT NULL DEFAULT '', public_status text
);
CREATE INDEX IF NOT EXISTS event_request ON event(request_id,seq);
CREATE TABLE IF NOT EXISTS attachment (
 id uuid PRIMARY KEY, request_id text NOT NULL REFERENCES request, name text NOT NULL, mime text NOT NULL, bytes bytea NOT NULL
);
CREATE TABLE IF NOT EXISTS related (
 first_id text REFERENCES request, second_id text REFERENCES request, CHECK(first_id<second_id), PRIMARY KEY(first_id,second_id)
);
CREATE TABLE IF NOT EXISTS preset (
 employee text REFERENCES directory, area text NOT NULL, name text NOT NULL, filters text NOT NULL, PRIMARY KEY(employee,area,name)
);
CREATE TABLE IF NOT EXISTS queue_history (
 seq bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, request_id text NOT NULL REFERENCES request, position int, at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS queue_history_request ON queue_history(request_id,seq DESC);
CREATE OR REPLACE VIEW active_queue AS
 SELECT r.id,row_number() OVER(PARTITION BY staff_id ORDER BY
 greatest(0,(CASE priority WHEN 'HIGH' THEN 0 WHEN 'MEDIUM' THEN 1 ELSE 2 END)
 -floor(greatest(0,extract(epoch FROM(now()-entered)))/(p.aging_hours*3600.0))),entered,r.id)::int AS position
 FROM request r CROSS JOIN portal_policy p WHERE r.status='PENDING';
CREATE OR REPLACE VIEW request_view AS
 SELECT r.id,r.form_key,r.owner_id,r.staff_id,r.service_id,r.category_id,r.subject,r.description,r.entered,
 r.fiscal,r.quarter,r.priority,r.status,r.faculty,r.faculty_name,r.faculty_group,r.department,r.department_name,
 r.requester,r.accepted,r.finished,r.finish_fiscal,r.deadline,r.paused,r.follow_date,r.follow_result,
 r.extension_hours,r.extension_reason,r.resolution,r.reason,r.acknowledged,r.original,r.version,
 q.position,s.name AS service,s.group_id,s.scope,coalesce(c.name,r.category_id) AS category,d.name AS staff,
 (timezone('Asia/Bangkok',r.entered))::date::text AS entered_day,
 (timezone('Asia/Bangkok',r.finished))::date::text AS finished_day,
 (extract(epoch FROM(coalesce(r.accepted,r.finished,now())-r.entered))/3600)::float AS wait_hours,
 (extract(epoch FROM(coalesce(r.finished,now())-r.accepted))/3600)::float AS work_hours,
 CASE WHEN r.status IN ('COMPLETED','CANCELLED','OUT_OF_SCOPE') THEN 'FINISHED' WHEN r.paused IS NOT NULL THEN 'PAUSED'
 WHEN now()>r.deadline THEN 'OVERDUE' WHEN now()+make_interval(hours=>p.soon_hours)>=r.deadline THEN 'DUE_SOON' ELSE 'ON_TRACK' END AS sla,
 CASE WHEN r.status IN ('COMPLETED','CANCELLED','OUT_OF_SCOPE') THEN 'FINISHED' WHEN r.paused IS NOT NULL THEN 'PAUSED'
 WHEN coalesce(r.follow_date,(timezone('Asia/Bangkok',r.deadline))::date)<(timezone('Asia/Bangkok',now()))::date THEN 'OVERDUE'
 WHEN coalesce(r.follow_date,(timezone('Asia/Bangkok',r.deadline))::date)=(timezone('Asia/Bangkok',now()))::date THEN 'DUE_SOON' ELSE 'ON_TRACK' END AS follow,
 r.contact_email,r.contact_phone,r.category_group,coalesce(cg.name,r.category_group) AS category_group_name
 FROM request r JOIN service s ON s.id=r.service_id JOIN directory d ON d.id=r.staff_id
 LEFT JOIN master c ON c.kind='category' AND c.id=r.category_id
 LEFT JOIN master cg ON cg.kind='categoryGroup' AND cg.id=r.category_group
 LEFT JOIN active_queue q ON q.id=r.id CROSS JOIN portal_policy p;
CREATE OR REPLACE FUNCTION work_deadline(starting timestamptz, hours numeric) RETURNS timestamptz LANGUAGE plpgsql STABLE AS $$
DECLARE p portal_policy; cursor_time timestamp := starting AT TIME ZONE 'Asia/Bangkok'; opening_time timestamp; closing_time timestamp;
 remaining interval := hours * interval '1 hour'; iterations int := 0;
BEGIN
 SELECT * INTO STRICT p FROM portal_policy;
 LOOP
 iterations := iterations+1;
 IF iterations>3660 THEN RAISE EXCEPTION 'Calendar has insufficient working days'; END IF;
 opening_time:=date_trunc('day',cursor_time)+p.opening*interval '1 hour';
 closing_time:=date_trunc('day',cursor_time)+p.closing*interval '1 hour';
 IF extract(isodow FROM cursor_time)::int=ANY(p.weekdays) AND NOT EXISTS(SELECT 1 FROM master WHERE kind='holiday' AND active AND id=cursor_time::date::text) THEN
 cursor_time:=greatest(cursor_time,opening_time);
 IF cursor_time<closing_time THEN
 IF remaining<=closing_time-cursor_time THEN RETURN (cursor_time+remaining) AT TIME ZONE 'Asia/Bangkok'; END IF;
 remaining:=remaining-(closing_time-cursor_time);
 END IF;
 END IF;
 cursor_time:=date_trunc('day',cursor_time)+interval '1 day';
 END LOOP;
END $$;
