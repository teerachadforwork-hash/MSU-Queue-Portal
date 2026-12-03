import { redirect } from 'next/navigation'

import { Alert, TextField, Typography } from '@mui/material'

import Logo from '@/components/layout/shared/Logo'
import { PostForm } from '@/components/portal/Forms'
import { Feedback, Submit } from '@/components/portal/Common'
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
      <section className='login-brand'>
        <Logo />
        <div>
          <h1>
            ศูนย์บริการคำร้อง
            <br />
            ระบบสารสนเทศ
          </h1>
          <p>กองแผนงาน มหาวิทยาลัยมหาสารคาม</p>
        </div>
        <footer>สำหรับบุคลากรมหาวิทยาลัยมหาสารคาม</footer>
      </section>
      <section className='login-form'>
        <div className='flow'>
          <div>
            <Typography variant='h4'>เข้าสู่ระบบ</Typography>
            <p className='subtle'>
              {mock ? 'ใช้บัญชีทดสอบเพื่อเข้าสู่พื้นที่ทำงาน' : 'บริการยืนยันตัวตนของมหาวิทยาลัย'}
            </p>
          </div>
          <Feedback params={q} />
          {q.session && <Alert severity='info'>กรุณาเข้าสู่ระบบเพื่อใช้งานต่อ</Alert>}
          {mock ? (
            <>
              <PostForm action='login' back='/login'>
                <TextField
                  required
                  id='login-employee'
                  label='รหัสพนักงาน'
                  name='employee'
                  autoComplete='username'
                  defaultValue='TEST-U01'
                />
                <TextField
                  required
                  id='login-password'
                  label='รหัสผ่านทดสอบ'
                  name='password'
                  type='password'
                  autoComplete='current-password'
                />
                <Submit label='เข้าสู่ระบบ' />
              </PostForm>
              <div className='info-strip'>
                <strong>บัญชีสำหรับทดลองใช้งาน</strong>
                <div>บุคลากร · TEST-U01</div>
                <div>เจ้าหน้าที่ · TEST-A01</div>
                <div>เจ้าหน้าที่ที่มีสิทธิ์บริหาร · TEST-M01</div>
                <div>รหัสผ่านทดสอบ · Queue-Demo-70</div>
              </div>
            </>
          ) : (
            <Alert severity='info'>อยู่ระหว่างเชื่อมต่อระบบยืนยันตัวตนมหาวิทยาลัย</Alert>
          )}
        </div>
      </section>
    </main>
  )
}
