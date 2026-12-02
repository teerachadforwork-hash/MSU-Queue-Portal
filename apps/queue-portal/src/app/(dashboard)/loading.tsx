import { Skeleton, Stack } from '@mui/material'

export default function Loading() {
  return (
    <Stack spacing={4} role='status' aria-label='กำลังโหลดข้อมูล'>
      <Skeleton height={75} />
      <Skeleton variant='rounded' height={120} />
      <Skeleton variant='rounded' height={300} />
    </Stack>
  )
}
