import { Header, Panel, Profile, Meta } from '@/components/portal/Common'
import { requireUser } from '@/server/auth'
import { permissions } from '@/domain/model'
import { rows } from '@/server/db'

export default async function ProfilePage() {
  const p = await requireUser()

  const services =
    p.role === 'ADMIN'
      ? await rows<{ name: string }>(
          'SELECT name FROM service JOIN assignment ON assignment.service=service.id WHERE staff=$1 ORDER BY name',
          [p.id]
        )
      : []

  
return (
    <div className='flow'>
      <Header title='ข้อมูลส่วนตัว' section='พื้นที่ส่วนบุคคล' />
      <Panel title='ข้อมูลบุคลากร'>
        <Profile p={p} />
      </Panel>
      <Panel title='สิทธิ์การใช้งาน'>
        <Meta
          values={{
            บทบาท: p.role === 'ADMIN' ? 'เจ้าหน้าที่กองแผนงาน' : 'บุคลากร',
            สิทธิ์เพิ่มเติม: p.permissions.map(k => permissions[k]).join(' · ') || '—'
          }}
        />
      </Panel>
      {p.role === 'ADMIN' && (
        <Panel title='ระบบที่รับผิดชอบ'>
          {services.map(s => s.name).join(' · ') || 'ยังไม่มีระบบที่ได้รับมอบหมาย'}
        </Panel>
      )}
    </div>
  )
}
