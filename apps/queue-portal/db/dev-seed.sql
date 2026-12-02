INSERT INTO master(kind,id,name,parent) VALUES
('faculty','F01','คณะมนุษยศาสตร์และสังคมศาสตร์','G1'),
('faculty','F02','คณะศึกษาศาสตร์','G1'),
('faculty','F03','คณะการบัญชีและการจัดการ','G1'),
('faculty','F04','คณะศิลปกรรมศาสตร์และวัฒนธรรมศาสตร์','G1'),
('faculty','F05','คณะการท่องเที่ยวและการโรงแรม','G1'),
('faculty','F06','วิทยาลัยการเมืองการปกครอง','G1'),
('faculty','F07','วิทยาลัยดุริยางคศิลป์','G1'),
('faculty','F08','คณะนิติศาสตร์','G1'),
('faculty','F09','คณะพยาบาลศาสตร์','G2'),
('faculty','F10','คณะเภสัชศาสตร์','G2'),
('faculty','F11','คณะสาธารณสุขศาสตร์','G2'),
('faculty','F12','คณะแพทยศาสตร์','G2'),
('faculty','F13','คณะสัตวแพทยศาสตร์','G2'),
('faculty','F14','คณะวิทยาศาสตร์','G3'),
('faculty','F15','คณะวิศวกรรมศาสตร์','G3'),
('faculty','F16','คณะเทคโนโลยี','G3'),
('faculty','F17','คณะวิทยาการสารสนเทศ','G3'),
('faculty','F18','คณะสิ่งแวดล้อมและทรัพยากรศาสตร์','G3'),
('faculty','F19','คณะสถาปัตยกรรมศาสตร์ ผังเมืองและนฤมิตศิลป์','G3'),
('category','C01','ไม่สามารถเข้าสู่ระบบได้',NULL),
('category','C02','ระบบไม่สามารถใช้งานได้',NULL),
('category','C03','ไม่สามารถบันทึกข้อมูลได้',NULL),
('category','C04','ข้อมูลผิดพลาดหรือไม่ถูกต้อง',NULL),
('category','C05','ขอเพิ่มหรือแก้ไขข้อมูล',NULL),
('category','C06','ขอสิทธิ์การเข้าใช้งาน',NULL),
('category','C07','ปัญหาการออกรายงาน',NULL),
('category','C08','ขอคำแนะนำการใช้งาน',NULL),
('category','C09','ขอปรับปรุงหรือเพิ่มฟังก์ชัน',NULL),
('category','C10','ปัญหาด้านประสิทธิภาพระบบ',NULL),
('category','C11','อื่น ๆ',NULL),
('facultyGroup','G1','มนุษยศาสตร์และสังคมศาสตร์',NULL),
('facultyGroup','G2','วิทยาศาสตร์สุขภาพ',NULL),
('facultyGroup','G3','วิทยาศาสตร์และเทคโนโลยี',NULL),
('department','D1','สำนักงานคณะ',NULL),
('department','D2','กองแผนงาน',NULL),
('serviceGroup','S1','กลุ่มงานแผน',NULL),
('serviceGroup','S2','กลุ่มงานข้อมูล',NULL),
('returnReason','R1','ประเด็นที่แจ้งอยู่นอกขอบเขตบริการ',NULL) ON CONFLICT DO NOTHING;
INSERT INTO directory(id,name,department,faculty,email,phone,role,permissions) VALUES
('TEST-U01','ปาริชาติ บุคลากรทดสอบ','D1','F17','user01@example.invalid','000-000-0001','USER','{}'),
('TEST-U02','ธนภัทร บุคลากรทดสอบ','D1','F02','user02@example.invalid','000-000-0002','USER','{}'),
('TEST-A01','วรพล เจ้าหน้าที่ทดสอบ','D2','F17','staff01@example.invalid','000-000-0003','ADMIN','{}'),
('TEST-A02','นิศา เจ้าหน้าที่ทดสอบ','D2','F02','staff02@example.invalid','000-000-0004','ADMIN','{}'),
('TEST-M01','สุภาวดี ผู้ดูแลทดสอบ','D2','F17','manager@example.invalid','000-000-0005','ADMIN','{overview,staff,services,masters,permissions,settings,audit,extensions}')
ON CONFLICT DO NOTHING;
INSERT INTO service(id,name,group_id,scope,active,categories) SELECT 'SVC-'||n,'ระบบทดสอบ '||lpad(n::text,2,'0'),
 CASE WHEN n%2=0 THEN 'S2' ELSE 'S1' END,'สนับสนุนการใช้งานระบบทดสอบ '||n,true,
 CASE WHEN n%2=0 THEN ARRAY['C01','C02','C05','C07','C08','C11'] ELSE ARRAY['C01','C02','C03','C04','C06','C08','C09','C10','C11'] END
 FROM generate_series(1,40) n ON CONFLICT DO NOTHING;
INSERT INTO assignment SELECT CASE WHEN n%3=0 THEN 'TEST-A02' ELSE 'TEST-A01' END,'SVC-'||n,true FROM generate_series(1,40)n ON CONFLICT DO NOTHING;
INSERT INTO assignment SELECT 'TEST-M01',id,false FROM service ON CONFLICT DO NOTHING;
WITH demo AS (SELECT n,CASE WHEN n<4 THEN (make_date(extract(year FROM now() AT TIME ZONE 'Asia/Bangkok')::int-(CASE WHEN extract(month FROM now() AT TIME ZONE 'Asia/Bangkok')<10 THEN 1 ELSE 0 END),9,28)::timestamp AT TIME ZONE 'Asia/Bangkok') ELSE now()-n*interval '3 hours' END AS t,
 (ARRAY['PENDING','ACCEPTED','IN_PROGRESS','COMPLETED','CANCELLED','OUT_OF_SCOPE'])[(n%6)+1] AS st FROM generate_series(0,29)n)
INSERT INTO request(id,form_key,owner_id,staff_id,service_id,category_id,subject,description,entered,fiscal,quarter,priority,status,faculty,faculty_name,faculty_group,department,department_name,requester,accepted,finished,finish_fiscal,deadline,resolution,reason)
SELECT 'DEMO-'||lpad(n::text,4,'0'),gen_random_uuid(),d.id,a.staff,a.service,'C02',
 (ARRAY['เปิดหน้ารายงานไม่ได้','ตรวจสอบข้อมูลประจำเดือน','ขอคำแนะนำการใช้งาน'])[(n%3)+1],'ข้อมูลตัวอย่างสำหรับทดสอบขั้นตอนการให้บริการ',t,
 extract(year FROM (t AT TIME ZONE 'Asia/Bangkok')+interval '3 months')::int+543,extract(quarter FROM (t AT TIME ZONE 'Asia/Bangkok')+interval '3 months')::int,
 (ARRAY['HIGH','MEDIUM','LOW'])[((n/2)%3)+1],st,d.faculty,f.name,f.parent,d.department,'สำนักงานคณะ',d.name,
 CASE WHEN st IN ('ACCEPTED','IN_PROGRESS','COMPLETED') THEN t+interval '1 hour' END,
 CASE WHEN st IN ('COMPLETED','CANCELLED','OUT_OF_SCOPE') THEN t+interval '2 hours' END,
 CASE WHEN st='COMPLETED' THEN extract(year FROM ((t+interval '2 hours') AT TIME ZONE 'Asia/Bangkok')+interval '3 months')::int+543 END,
 work_deadline(t,8),CASE WHEN st='COMPLETED' THEN 'ตรวจสอบและแก้ไขข้อมูลเรียบร้อยแล้ว' END,
 CASE WHEN st='OUT_OF_SCOPE' THEN 'งานที่แจ้งอยู่นอกขอบเขตของระบบนี้' WHEN st='CANCELLED' THEN 'ผู้แจ้งยกเลิกคำร้องทดสอบ' END
 FROM demo JOIN directory d ON d.id=CASE WHEN n%4=0 THEN 'TEST-U02' ELSE 'TEST-U01' END
 JOIN master f ON f.kind='faculty' AND f.id=d.faculty JOIN assignment a ON a.service='SVC-'||(1+n%8) AND a.primary_staff
 ON CONFLICT DO NOTHING;
INSERT INTO event(request_id,actor,action,public_status,at)
 SELECT id,owner_id,'create','PENDING',entered FROM request WHERE id LIKE 'DEMO-%' AND NOT EXISTS(SELECT 1 FROM event WHERE request_id=request.id AND action='create');
INSERT INTO event(request_id,actor,action,public_status,at)
 SELECT id,staff_id,'transition',step,entered+delta FROM request CROSS JOIN (VALUES ('ACCEPTED',interval '1 hour'),('IN_PROGRESS',interval '90 minutes'),('COMPLETED',interval '2 hours'),('CANCELLED',interval '2 hours'),('OUT_OF_SCOPE',interval '2 hours')) s(step,delta)
 WHERE id LIKE 'DEMO-%' AND (status=step OR (step='ACCEPTED' AND status IN ('IN_PROGRESS','COMPLETED')) OR (step='IN_PROGRESS' AND status='COMPLETED'))
 AND NOT EXISTS(SELECT 1 FROM event WHERE request_id=request.id AND public_status=step);
INSERT INTO master(kind,id,name) SELECT DISTINCT 'fiscal',fiscal::text,fiscal::text FROM request ON CONFLICT DO NOTHING;
