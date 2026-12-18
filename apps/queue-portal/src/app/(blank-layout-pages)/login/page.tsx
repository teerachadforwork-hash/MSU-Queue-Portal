import { redirect } from 'next/navigation'

import Image from 'next/image'

import { Alert } from '@mui/material'

import Logo from '@/components/layout/shared/Logo'
import ModeDropdown from '@/components/layout/shared/ModeDropdown'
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
      <div className='login-identity'>
        <Logo />
        <span>MSU-ReQuest</span>
      </div>
      <div className='login-mode'>
        <ModeDropdown />
      </div>
      <section className='login-brand' aria-labelledby='portal-title'>
        <div className='login-brand-copy'>
          <h1 id='portal-title'>ศูนย์บริการคำร้องระบบสารสนเทศ</h1>
          <p>กองแผนงาน มหาวิทยาลัยมหาสารคาม</p>
        </div>
        <div className='login-scene' aria-hidden='true'>
          <Image
            className='login-illustration'
            src='/images/illustrations/characters/msuGradution.jpg'
            alt=''
            width={718}
            height={1256}
            sizes='(max-width: 800px) 1px, 32vw'
            priority
          />
        </div>
      </section>
      <section className='login-form' aria-labelledby='login-title'>
        <div className='login-panel flow'>
          <div className='login-heading'>
            <h2 id='login-title'>เข้าสู่ระบบ</h2>
            <p className='subtle'>
              {mock ? 'ใช้รหัสพนักงานและรหัสผ่านเพื่อจัดการคำร้องของคุณ' : 'บริการยืนยันตัวตนของมหาวิทยาลัย'}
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
