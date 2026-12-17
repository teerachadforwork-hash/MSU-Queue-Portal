import Link from 'next/link'

export default function Missing() {
  return (
    <main className='standalone'>
      <h1>ไม่พบหน้าที่ต้องการ</h1>
      <p>ตรวจสอบที่อยู่หรือกลับไปยังพื้นที่ทำงาน</p>
      <Link href='/home'>
        <i aria-hidden='true' className='ri-arrow-left-line' /> กลับหน้าหลัก
      </Link>
    </main>
  )
}
