import { current } from '@/server/auth'
import { rows } from '@/server/db'
import { scope } from '@/server/query'

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const p = await current()

  if (!p || p.role !== 'ADMIN') return new Response(null, { status: 403 })
  const { id } = await params

  const [file] = await rows<{ name: string; mime: string; base64: string }>(
    'SELECT a.name,a.mime,a.base64 FROM attachment a JOIN request_view v ON v.id=a.request_id WHERE ' +
      scope(p, 'admin') +
      ' AND a.id::text=$2',
    [p.id, id]
  )

  if (!file) return new Response(null, { status: 404 })
  
return new Response(new Uint8Array(Buffer.from(file.base64, 'base64')), {
    headers: {
      'Content-Type': file.mime,
      'Content-Disposition': "attachment; filename*=UTF-8''" + encodeURIComponent(file.name),
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff'
    }
  })
}
