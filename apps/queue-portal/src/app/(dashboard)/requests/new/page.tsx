import { randomUUID } from 'node:crypto'

import { notFound } from 'next/navigation'

import { Header, Panel, Profile, Feedback } from '@/components/portal/Common'
import { RequestForm } from '@/components/portal/RequestForm'
import { requireUser } from '@/server/auth'
import { fiscalPeriod } from '@/domain/model'
import { availableServices, masters, one, cleanSearch, policy } from '@/server/query'
import type { Search } from '@/server/query'
import { rows } from '@/server/db'
import type { Service } from '@/domain/model'

export default async function NewRequest({ searchParams }: { searchParams: Promise<Search> }) {
  const p = await requireUser(),
    q = cleanSearch(await searchParams),
    id = q.edit || q.original

  const [services, entries, r, config] = await Promise.all([
    availableServices(),
    masters(),
    id ? one(p, 'personal', id) : undefined,
    policy()
  ])

  if (id && (!r || (q.edit && r.status !== 'PENDING'))) notFound()

  if (q.edit && r && !services.some(s => s.id === r.service_id)) {
    const [s] = await rows<Service>('SELECT * FROM service WHERE id=$1', [r.service_id])

    if (s) services.push(s)
  }

  const fy = fiscalPeriod(new Date())

  const attachments =
    q.edit && r
      ? await rows<{ name: string }>('SELECT name FROM attachment WHERE request_id=$1 ORDER BY name', [r.id])
      : []

  return (
    <div className='flow'>
      <Header title={q.edit ? 'แก้ไขคำร้อง' : 'ส่งคำร้องใหม่'} section='พื้นที่ส่วนบุคคล' />
      <Feedback params={q} />
      <div className='request-layout'>
        <Panel title={'แบบฟอร์มคำร้อง · ปีงบประมาณ ' + (r && q.edit ? r.fiscal : fy.year)}>
          {r && (
            <p className='request-reference'>
              {q.edit ? 'กำลังแก้ไขคำร้อง ' : 'อ้างอิงคำร้องเดิม '}
              {r.id}
            </p>
          )}
          <RequestForm
            services={services.map(({ id, name, scope, categories }) => ({ id, name, scope, categories }))}
            attachmentNames={attachments.map(a => a.name)}
            categories={entries.filter(x => x.kind === 'category' && x.active)}
            email={(q.edit && r?.contact_email) || p.email}
            phone={(q.edit && r?.contact_phone) || p.phone}
            formKey={randomUUID()}
            back={'/requests/new' + (id ? '?' + (q.edit ? 'edit' : 'original') + '=' + id : '')}
            policy={{ file_mb: config.file_mb, file_types: config.file_types }}
            initial={
              r
                ? {
                    id: r.id,
                    service_id: r.service_id,
                    category_id: r.category_id,
                    subject: r.subject,
                    description: r.description,
                    version: r.version,
                    edit: !!q.edit
                  }
                : undefined
            }
          />
        </Panel>
        <Panel title='ข้อมูลผู้ส่งคำร้อง'>
          <Profile p={p} />
        </Panel>
      </div>
    </div>
  )
}
