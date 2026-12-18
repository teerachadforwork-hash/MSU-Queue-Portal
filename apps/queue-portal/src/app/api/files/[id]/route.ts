import { current } from '@/server/auth'
import { rows } from '@/server/db'
import { scope } from '@/server/query'

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const p = await current()

  if (!p) return new Response(null, { status: 403 })
  const { id } = await params
  const access = p.role === 'ADMIN' ? '(' + scope(p, 'admin') + ' OR v.owner_id=$1)' : 'v.owner_id=$1'

  const [file] = await rows<{ name: string; mime: string; bytes: Buffer }>(
    'SELECT a.name,a.mime,a.bytes FROM attachment a JOIN request_view v ON v.id=a.request_id WHERE ' +
      access +
      ' AND a.id::text=$2',
    [p.id, id]
  )

  if (!file) return new Response(null, { status: 404 })
  
return new Response(new Uint8Array(file.bytes), {
    headers: {
      'Content-Type': file.mime,
      'Content-Disposition': "attachment; filename*=UTF-8''" + encodeURIComponent(file.name),
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff'
    }
  })
}
