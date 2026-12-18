import { NextResponse } from 'next/server'

import { current, login, logout } from '@/server/auth'
import { tx } from '@/server/db'
import { InputError, check } from '@/domain/model'
import { manage } from '@/server/management'
import { required, submit, updateTicket } from '@/server/workflow'

export const runtime = 'nodejs'

export async function POST(req: Request, { params }: { params: Promise<{ action: string }> }) {
  const base = new URL(process.env.PORTAL_ORIGIN || req.url)

  if (req.headers.get('origin') !== base.origin) return new Response('แหล่งที่มาของคำขอไม่ถูกต้อง', { status: 403 })
  if (Number(req.headers.get('content-length')) > 16 * 1024 * 1024)
    return new Response('ไฟล์มีขนาดใหญ่เกินกำหนด', { status: 413 })
  const { action } = await params
  let path = '/home'

  try {
    const form = await req.formData()
    const back = String(form.get('back') ?? '')

    if (/^\/(home|login|profile|history|requests|admin)([/?][A-Za-z0-9_/%?=&.-]*)?$/.test(back) && !back.includes('//'))
      path = back

    if (action === 'login') {
      path = '/login'
      await login(required(form, 'employee', 50), required(form, 'password', 100))
      const p = await current()

      path = p?.role === 'ADMIN' ? '/admin' : '/home'
    } else if (action === 'logout') {
      await logout()
      path = '/login'
    } else {
      const result = await tx(async db => {
        const p = await current(db)

        if (!p) return '/login?session=expired'

        if (action === 'create') {
          const id = await submit(db, p, form)

          
return '/requests/' + id + '/result'
        }

        if (action === 'update') {
          const id = required(form, 'id', 80),
            view = form.get('view') === 'admin' ? 'admin' : 'personal'

          await updateTicket(db, p, view, id, form)
          if (form.get('op') === 'transfer') return '/admin/requests?saved=1'
          
return (view === 'admin' ? '/admin' : '') + '/requests/' + id + '?saved=1'
        }

        if (action === 'manage') {
          const area = required(form, 'area', 40)

          await manage(db, p, area, form)

          if (form.get('op') === 'master' || form.get('op') === 'masterCreate') {
            return '/admin/manage/' + area + '?kind=' + encodeURIComponent(String(form.get('kind'))) + '&saved=1#master-data'
          }

          return '/admin/manage/' + area + '?saved=1'
        }

        if (action === 'preset') {
          check(p.role === 'ADMIN', 'ไม่มีสิทธิ์')

          const area = required(form, 'area', 30),
            name = required(form, 'name', 60),
            filters = String(form.get('filters') ?? '')

          check(
            ['requests', 'queue', 'work', 'history', 'returned', 'reports'].includes(area) && filters.length <= 4000,
            'ชุดตัวกรองไม่ถูกต้อง'
          )
          await db.query(
            'INSERT INTO preset VALUES($1,$2,$3,$4) ON CONFLICT(employee,area,name) DO UPDATE SET filters=excluded.filters',
            [p.id, area, name, filters]
          )
          
return '/admin/' + area + '?' + filters
        }

        throw new InputError('ไม่พบการดำเนินการ')
      })

      path = result
    }
  } catch (e) {
    const message = e instanceof InputError ? e.message : 'บันทึกไม่สำเร็จ กรุณาตรวจสอบข้อมูลและลองอีกครั้ง'

    if (!(e instanceof InputError)) console.error('Portal operation failed', e instanceof Error ? e.name : 'unknown')
    const target = new URL(path, base)

    target.searchParams.set('error', message)
    
return NextResponse.redirect(target, 303)
  }

  
return NextResponse.redirect(new URL(path, base), 303)
}
