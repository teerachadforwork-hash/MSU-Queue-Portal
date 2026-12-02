# ผลสำรวจโครงการ

FRS มี 214 Functional Requirements, 35 Business Rules และ 20 NFR ฉบับที่ใช้ยังรอหน่วยงานรับรอง รายการตรวจสอบรายข้ออยู่ใน REQUIREMENTS_TRACEABILITY_MATRIX.md ข้อกำหนดข้อ 10 อนุญาตให้ Admin ใช้พื้นที่ส่วนบุคคลได้ จึงต้องแยกมุมมองคำร้องตนเองจากงานของเจ้าหน้าที่แม้เป็นบัญชีเดียวกัน

ชุด Materio ประกอบด้วย JavaScript และ TypeScript ทั้ง starter-kit และ full-version เลือกแก้ TypeScript starter-kit โดยตรง ใช้ Next 16.1.1 App Router, React 19.2.1, MUI 7.3.6, TypeScript 5.9.3 strict, pnpm lockfile v9 และ Node 22 กลุ่ม (dashboard) และ (blank-layout-pages) แยก private layout และ login ไว้แล้ว ส่วน full-version มี NextAuth, SQLite Prisma และตัวอย่าง CRM/Chat/Commerce ที่ไม่ได้เป็นบริการของมหาวิทยาลัย

ใช้ Providers, VerticalLayout, BlankLayout, Navigation, Menu, Iconify, core theme และโครงสร้าง server helpers เดิม ปรับเมนู, โลโก้ข้อความ, theme และเส้นทางตัวอย่าง เพิ่ม authentication adapter, server authorization, transaction, PostgreSQL schema, query, workflow และหน้าภาษาไทย ยังไม่มี SSO, รายชื่อระบบจริง, โมเดลที่ประเมินแล้ว หรือค่ากฎที่อนุมัติ

ไม่เปิด chat, notifications, service catalog สำหรับผู้แจ้ง, manual priority/queue, โอนงาน, ดาวน์โหลดเอกสารโดยผู้แจ้ง หรือหน้าตรวจ AI รายคำร้อง ข้อกำหนดเรื่องยืนยันผลและเปิดงานผิดพลาดใช้คนละสิทธิ์
