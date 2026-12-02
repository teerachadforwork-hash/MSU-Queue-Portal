'use client'
import { Alert, Button } from '@mui/material'

export default function ErrorView({ reset }: { error: Error; reset: () => void }) {
  return (
    <Alert severity='error' action={<Button onClick={reset}>ลองอีกครั้ง</Button>}>
      โหลดข้อมูลไม่สำเร็จ กรุณาตรวจสอบการเชื่อมต่อฐานข้อมูล
    </Alert>
  )
}
