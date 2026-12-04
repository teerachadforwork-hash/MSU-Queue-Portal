'use client'

import { useState } from 'react'

import { Button, IconButton, InputAdornment, TextField } from '@mui/material'

import { PostForm } from './Forms'

const accounts = [
  ['TEST-U01', 'บุคลากร'],
  ['TEST-A01', 'เจ้าหน้าที่'],
  ['TEST-M01', 'เจ้าหน้าที่ที่มีสิทธิ์บริหาร']
]

export default function DemoLoginForm() {
  const [employee, setEmployee] = useState('TEST-U01')
  const [password, setPassword] = useState('')
  const [visible, setVisible] = useState(false)
  const [notice, setNotice] = useState('')

  return (
    <>
      <PostForm action='login' back='/login'>
        <TextField
          required
          id='login-employee'
          label='รหัสพนักงาน'
          name='employee'
          autoComplete='username'
          value={employee}
          onChange={e => setEmployee(e.target.value)}
        />
        <TextField
          required
          id='login-password'
          label='รหัสผ่านทดสอบ'
          name='password'
          autoComplete='current-password'
          type={visible ? 'text' : 'password'}
          value={password}
          onChange={e => setPassword(e.target.value)}
          slotProps={{
            input: {
              endAdornment: (
                <InputAdornment position='end'>
                  <IconButton
                    type='button'
                    edge='end'
                    aria-label={visible ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'}
                    onMouseDown={e => e.preventDefault()}
                    onClick={() => setVisible(!visible)}
                  >
                    <i aria-hidden='true' className={visible ? 'ri-eye-off-line' : 'ri-eye-line'} />
                  </IconButton>
                </InputAdornment>
              )
            }
          }}
        />
        <Button
          type='submit'
          fullWidth
          variant='contained'
          endIcon={<i aria-hidden='true' className='ri-arrow-right-line' />}
        >
          เข้าสู่ระบบ
        </Button>
      </PostForm>
      <details className='demo-accounts'>
        <summary>เลือกบัญชีสำหรับทดลองใช้งาน</summary>
        {accounts.map(([id, label]) => (
          <Button
            key={id}
            fullWidth
            color='inherit'
            onClick={() => {
              setEmployee(id)
              setPassword('Queue-Demo-70')
              setNotice('กรอกบัญชี ' + label + ' แล้ว กดเข้าสู่ระบบเพื่อใช้งาน')
            }}
          >
            <span>{label}</span>
            <span className='subtle'>{id}</span>
          </Button>
        ))}
      </details>
      <span className='sr-only' role='status'>
        {notice}
      </span>
    </>
  )
}
