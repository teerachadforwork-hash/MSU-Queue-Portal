import { current } from '@/server/auth'
import { log, rows, tx } from '@/server/db'
import { allowed, check, InputError } from '@/domain/model'

export async function GET() {
  const p = await current()

  if (!p || !allowed(p, 'settings')) return new Response(null, { status: 403 })

  const [models, errors] = await Promise.all([
    rows('SELECT version,evidence,evaluation,enabled FROM model_version ORDER BY version'),
    rows('SELECT at,error_code FROM prediction WHERE error_code IS NOT NULL ORDER BY id DESC LIMIT 100')
  ])

  
return Response.json({ fallback: 'rules-v1', models, errors }, { headers: { 'Cache-Control': 'no-store' } })
}

export async function POST(req: Request) {
  if (req.headers.get('origin') !== new URL(req.url).origin) return new Response(null, { status: 403 })

  try {
    const body = (await req.json()) as {
      op?: string
      version?: string
      evidence?: string
      evaluation?: { accuracy?: number; macroF1?: number; mcc?: number; recall?: number[]; confusion?: number[][] }
    }

    const ok = await tx(async db => {
      const p = await current(db)

      if (!p || !allowed(p, 'settings')) return false
      const version = body.version

      if (body.op === 'disable') {
        await db.query('UPDATE model_version SET enabled=false WHERE enabled')
      } else {
        check(
          typeof version === 'string' && /^[\w.-]{1,80}$/.test(version) && version !== 'rules-v1',
          'ระบุเวอร์ชันโมเดล'
        )
        if (body.op === 'register') {
          const m = body.evaluation
          const unit = (x: unknown) => typeof x === 'number' && Number.isFinite(x) && x >= 0 && x <= 1

          check(
            typeof body.evidence === 'string' &&
              body.evidence.trim() &&
              body.evidence.length <= 500 &&
              m &&
              unit(m.accuracy) &&
              unit(m.macroF1) &&
              typeof m.mcc === 'number' &&
              Math.abs(m.mcc) <= 1 &&
              Array.isArray(m.recall) &&
              m.recall.length === 3 &&
              m.recall.every(unit) &&
              Array.isArray(m.confusion) &&
              m.confusion.length === 3 &&
              m.confusion.every(r => Array.isArray(r) && r.length === 3 && r.every(v => Number.isInteger(v) && v >= 0)),
            'ต้องมีหลักฐานผลประเมินและตัวชี้วัดครบ'
          )
          check(
            !(await rows('SELECT version FROM model_version WHERE version=$1', [version], db)).length,
            'มีเวอร์ชันนี้แล้ว'
          )
          await db.query('INSERT INTO model_version(version,evidence,evaluation) VALUES($1,$2,$3)', [
            version,
            body.evidence,
            m
          ])
        } else if (body.op === 'activate') {
          check(
            process.env.AI_MODEL_URL &&
              (await rows('SELECT version FROM model_version WHERE version=$1', [version], db)).length,
            'ต้องกำหนด endpoint และลงทะเบียนผลประเมินก่อน'
          )
          await db.query('UPDATE model_version SET enabled=false WHERE enabled')
          await db.query('UPDATE model_version SET enabled=true WHERE version=$1', [version])
        } else check(false, 'คำสั่งไม่ถูกต้อง')
      }

      await log(db, p.id, 'model.' + body.op, version ?? '')
      
return true
    })

    
return new Response(null, { status: ok ? 204 : 403 })
  } catch (e) {
    if (e instanceof InputError) return Response.json({ error: e.message }, { status: 422 })
    
return Response.json({ error: 'ดำเนินการไม่สำเร็จ' }, { status: 400 })
  }
}
