import { Alert, Button, Chip, TextField } from '@mui/material'

import type { Entry } from '@/domain/model'
import { categoryGroups } from '@/domain/model'
import { masterAreas, masterLabels } from '@/server/management'
import type { Params } from '@/server/query'
import { options, Panel } from './Common'
import { PostForm, Select } from './Forms'

export default function MasterData({ area, entries, query }: { area: string; entries: Entry[]; query: Params }) {
  const kinds = masterAreas[area]
  const kind = kinds.includes(query.kind) ? query.kind : kinds[0]
  const label = masterLabels[kind]
  const nameLabel = area === 'units' ? 'ชื่อ' + label : 'ชื่อที่แสดง'
  const path = '/admin/manage/' + area
  const list = entries.filter(entry => entry.kind === kind)
  const search = query.q?.trim().toLowerCase() ?? ''
  const matches = list.filter(entry => (entry.name + ' ' + entry.id).toLowerCase().includes(search))
  const entry = query.kind === kind ? list.find(item => item.id === query.id) : undefined

  const url = (params: Record<string, string> = {}) =>
    path + '?' + new URLSearchParams({ kind, ...(search ? { q: query.q } : {}), ...params })

  const editing = query.kind === kind && (query.new === '1' || !!entry)

  return (
    <section id='master-data' className='flow'>
      {kinds.length > 1 && (
        <nav className='actions' aria-label='เลือกประเภทข้อมูล'>
          {kinds.map(item => (
            <Button
              key={item}
              href={path + '?kind=' + item + '#master-data'}
              variant={item === kind ? 'contained' : 'outlined'}
              aria-current={item === kind ? 'page' : undefined}
            >
              {masterLabels[item]}
            </Button>
          ))}
        </nav>
      )}
      {editing ? (
        <Panel title={(entry ? 'แก้ไข' : 'เพิ่ม') + label}>
          <PostForm
            action='manage'
            back={path + '?' + new URLSearchParams(entry ? { kind, id: entry.id } : { kind, new: '1' })}
            hidden={{ area, kind, op: entry ? 'master' : 'masterCreate' }}
          >
            <div className='form-grid'>
              <TextField
                size='small'
                name='id'
                label={kind === 'holiday' ? 'วันที่หยุด' : 'รหัส' + label}
                type={kind === 'holiday' ? 'date' : 'text'}
                defaultValue={entry?.id ?? ''}
                required
                slotProps={{ inputLabel: { shrink: true }, htmlInput: { readOnly: !!entry, maxLength: 100 } }}
              />
              <TextField
                size='small'
                name='name'
                label={nameLabel}
                defaultValue={entry?.name ?? ''}
                required
                slotProps={{ htmlInput: { maxLength: 200 } }}
              />
              {kind === 'category' && (
                <Select name='category_group' label='กลุ่มประเภทคำร้อง' required empty='เลือกกลุ่มประเภทคำร้อง'
                  options={options(categoryGroups)} value={entry?.parent ?? ''} />
              )}
            </div>
            <label className='native-check'>
              <input type='checkbox' name='active' defaultChecked={entry?.active ?? true} />
              เปิดใช้งาน
            </label>
            <div className='actions'>
              <Button variant='contained' type='submit'>
                บันทึก{label}
              </Button>
              <Button href={url() + '#master-data'}>ยกเลิก</Button>
            </div>
          </PostForm>
        </Panel>
      ) : (
        <Panel title={'รายการ' + label}>
          <div className='flow'>
            <div className='caption-row'>
              <form method='get' action={path + '#master-data'} className='actions'>
                <input type='hidden' name='kind' value={kind} />
                <TextField size='small' name='q' label='ค้นหาชื่อหรือรหัส' defaultValue={query.q ?? ''} />
                <Button type='submit' variant='outlined'>
                  ค้นหา
                </Button>
                {search && <Button href={path + '?kind=' + kind + '#master-data'}>ล้างการค้นหา</Button>}
              </form>
              <Button
                href={url({ new: '1' }) + '#master-data'}
                variant='contained'
                startIcon={<i className='ri-add-line' />}
              >
                เพิ่ม{label}
              </Button>
            </div>
            {matches.length ? (
              <div className='table-scroll'>
                <table className='manage-table' aria-label={'รายการ' + label}>
                  <thead>
                    <tr>
                      <th>{nameLabel}</th>
                      <th>รหัส</th>
                      {kind === 'category' && <th>กลุ่มประเภทคำร้อง</th>}
                      <th>สถานะ</th>
                      <th>จัดการ</th>
                    </tr>
                  </thead>
                  <tbody>
                    {matches.map(item => (
                      <tr key={item.id}>
                        <td>{item.name}</td>
                        <td>{item.id}</td>
                        {kind === 'category' && <td>{entries.find(g => g.kind === 'categoryGroup' && g.id === item.parent)?.name ?? '—'}</td>}
                        <td>
                          <Chip
                            size='small'
                            variant='outlined'
                            color={item.active ? 'success' : 'default'}
                            label={item.active ? 'ใช้งาน' : 'ระงับ'}
                          />
                        </td>
                        <td>
                          <Button
                            size='small'
                            href={url({ id: item.id }) + '#master-data'}
                            aria-label={'แก้ไข ' + item.name}
                          >
                            แก้ไข
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <Alert severity='info'>{search ? 'ไม่พบรายการที่ตรงกับคำค้น' : 'ยังไม่มีข้อมูล' + label}</Alert>
            )}
          </div>
        </Panel>
      )}
    </section>
  )
}
