import { redirect } from 'next/navigation'

import Image from 'next/image'

import { Alert } from '@mui/material'

import Logo from '@/components/layout/shared/Logo'
import DemoLoginForm from '@/components/portal/DemoLoginForm'
import { Feedback } from '@/components/portal/Common'
import { current, mockEnabled } from '@/server/auth'
import { cleanSearch } from '@/server/query'
import type { Search } from '@/server/query'

export default async function Login({ searchParams }: { searchParams: Promise<Search> }) {
  const p = await current()

  if (p) redirect(p.role === 'ADMIN' ? '/admin' : '/home')

  const q = cleanSearch(await searchParams),
    mock = mockEnabled()

  return (
    <main className='login-page'>
      <section className='login-brand' aria-labelledby='portal-title'>
        <Logo />
        <div className='login-brand-copy'>
          <h1 id='portal-title'>
            ศูนย์บริการคำร้อง
            <br />
            ระบบสารสนเทศ
          </h1>
          <p>กองแผนงาน มหาวิทยาลัยมหาสารคาม</p>
        </div>
        <Image
          className='login-illustration'
          src='/images/illustrations/portal-welcome.png'
          alt=''
          width={656}
          height={400}
          sizes='(max-width: 760px) 1px, 36vw'
        />
      </section>
      <section className='login-form' aria-labelledby='login-title'>
        <div className='login-panel flow'>
          <div className='login-heading'>
            <span className='icon-tile'>
              <i aria-hidden='true' className='ri-lock-2-line' />
            </span>
            <h2 id='login-title'>เข้าสู่ระบบ</h2>
            <p className='subtle'>
              {mock ? 'กรอกรหัสพนักงานและรหัสผ่าน หรือเลือกบัญชีทดลองด้านล่าง' : 'บริการยืนยันตัวตนของมหาวิทยาลัย'}
            </p>
          </div>
          <Feedback params={q} />
          {q.session && <Alert severity='info'>กรุณาเข้าสู่ระบบเพื่อใช้งานต่อ</Alert>}
          {mock ? <DemoLoginForm /> : <Alert severity='info'>อยู่ระหว่างเชื่อมต่อระบบยืนยันตัวตนมหาวิทยาลัย</Alert>}
        </div>
      </section>
    </main>
  )
}
