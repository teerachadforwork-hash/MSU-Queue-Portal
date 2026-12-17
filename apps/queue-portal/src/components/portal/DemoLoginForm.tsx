'use client'

import { useState } from 'react'

import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Button,
  IconButton,
  InputAdornment,
  TextField
} from '@mui/material'

import { PostForm } from './Forms'

const accounts = [
  ['TEST-U01', 'บุคลากร', 'ri-user-line'],
  ['TEST-A01', 'เจ้าหน้าที่', 'ri-customer-service-2-line'],
  ['TEST-M01', 'เจ้าหน้าที่ที่มีสิทธิ์บริหาร', 'ri-shield-user-line']
]

export default function DemoLoginForm() {
  const [employee, setEmployee] = useState('')
  const [password, setPassword] = useState('')
  const [visible, setVisible] = useState(false)
  const [expanded, setExpanded] = useState(false)

  return (
    <>
      <PostForm action='login' back='/login' className='login-fields flow'>
        <TextField
          required
          id='login-employee'
          label='รหัสพนักงาน'
          name='employee'
          autoComplete='username'
          value={employee}
          placeholder='กรอกรหัสพนักงาน'
          slotProps={{
            input: {
              startAdornment: (
                <InputAdornment position='start'>
                  <i aria-hidden='true' className='ri-user-3-line' />
                </InputAdornment>
              )
            }
          }}
          onChange={e => setEmployee(e.target.value)}
        />
        <TextField
          required
          id='login-password'
          label='รหัสผ่านทดสอบ'
          name='password'
          autoComplete='current-password'
          type={visible ? 'text' : 'password'}
          placeholder='กรอกรหัสผ่าน'
          value={password}
          onChange={e => setPassword(e.target.value)}
          slotProps={{
            input: {
              startAdornment: (
                <InputAdornment position='start'>
                  <i aria-hidden='true' className='ri-lock-2-line' />
                </InputAdornment>
              ),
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
          id='login-submit'
          size='large'
          fullWidth
          variant='contained'
          endIcon={<i aria-hidden='true' className='ri-arrow-right-line' />}
        >
          เข้าสู่ระบบ
        </Button>
      </PostForm>
      <Accordion className='demo-accounts' disableGutters expanded={expanded} onChange={(_, open) => setExpanded(open)}>
        <AccordionSummary expandIcon={<i aria-hidden='true' className='ri-arrow-down-s-line' />}>
          <i aria-hidden='true' className='ri-group-line' />
          เลือกบัญชีสำหรับทดลองใช้งาน
        </AccordionSummary>
        <AccordionDetails>
          {accounts.map(([id, label, icon]) => (
            <Button
              key={id}
              fullWidth
              color='inherit'
              startIcon={<i aria-hidden='true' className={icon} />}
              onClick={() => {
                setEmployee(id)
                setPassword('Queue-Demo-70')
                setVisible(false)
                setExpanded(false)
                document.getElementById('login-submit')?.focus()
              }}
            >
              <span>{label}</span>
              <span className='subtle'>{id}</span>
            </Button>
          ))}
        </AccordionDetails>
      </Accordion>
    </>
  )
}
