import 'server-only'

export interface Proposal {
  id: number
  proposal_code: string | null
  status: string
  budget_year: number | null
  proposal_type: string | null
  project_name: string
  responsible_unit: string | null
  faculty_name: string | null
  created_at: string | null
  updated_at: string | null
  submitted_at: string | null
  approved_at: string | null
}

export interface ProposalSearchResult {
  total: number
  limit: number
  offset: number
  items: Proposal[]
}

export interface ProposalSearchFilters extends Record<string, string | number | undefined> {
  q?: string
  status?: string
  budget_year?: number
  proposal_type?: string
  faculty_id?: string
  limit: number
  offset: number
}

export interface Department {
  departmentid: string
  facultyid: string
  departmentname: string
  departmentnameeng: string | null
  departmentstatus: number
}

export interface DepartmentSearchResult {
  total: number
  limit: number
  offset: number
  items: Department[]
}

export interface DepartmentSearchFilters extends Record<string, string | number | undefined> {
  q?: string
  department_id?: string
  faculty_id?: string
  limit: number
  offset: number
}

export interface WarehouseHealth {
  [key: string]: string
}

export class WarehouseApiError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'WarehouseApiError'
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isSafeInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value)
}

function isStringRecord(value: unknown): value is Record<string, string> {
  return isRecord(value) && Object.values(value).every(item => typeof item === 'string')
}

function optionalString(value: unknown, field: string): string | null {
  if (value === undefined || value === null) return null
  if (typeof value !== 'string') throw new WarehouseApiError(`ข้อมูล API ไม่ถูกต้อง: ${field}`)

  return value
}

function optionalNumber(value: unknown, field: string): number | null {
  if (value === undefined || value === null) return null
  if (typeof value !== 'number' || !Number.isFinite(value)) throw new WarehouseApiError(`ข้อมูล API ไม่ถูกต้อง: ${field}`)

  return value
}

function requiredIdentifier(value: unknown, field: string): string {
  if (typeof value === 'string' && value.length > 0) return value
  if (typeof value === 'number' && Number.isFinite(value)) return String(value)

  throw new WarehouseApiError(`ข้อมูลหน่วยงานไม่ถูกต้อง: ${field}`)
}

async function getWarehouseData(
  path: string,
  filters: Record<string, string | number | undefined>,
  includeApiKey = true
) {
  const baseUrl = process.env.PROPOSAL_WAREHOUSE_API_URL || 'http://202.28.32.39:8000'
  let url: URL

  try {
    url = new URL(path, baseUrl)
  } catch {
    throw new WarehouseApiError('ตั้งค่า URL ของ Proposal Warehouse API ไม่ถูกต้อง')
  }

  const apiKey = includeApiKey ? process.env.PROPOSAL_WAREHOUSE_API_KEY?.trim() : undefined
  const isLoopback = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)

  if (apiKey && url.protocol !== 'https:' && !isLoopback) {
    throw new WarehouseApiError('ไม่ส่ง API key ผ่าน HTTP ที่ไม่เข้ารหัส กรุณาตั้งค่า API URL เป็น HTTPS')
  }

  for (const [key, value] of Object.entries(filters)) {
    if (value !== undefined) url.searchParams.set(key, String(value))
  }

  let response: Response

  try {
    response = await fetch(url, {
      headers: apiKey ? { 'x-api-key': apiKey } : undefined,
      cache: 'no-store',
      signal: AbortSignal.timeout(10_000)
    })
  } catch {
    throw new WarehouseApiError('เชื่อมต่อ Proposal Warehouse API ไม่สำเร็จ กรุณาลองใหม่อีกครั้ง')
  }

  if (!response.ok) {
    throw new WarehouseApiError(`Proposal Warehouse API ตอบกลับด้วยสถานะ ${response.status}`)
  }

  try {
    return await response.json() as unknown
  } catch {
    throw new WarehouseApiError('Proposal Warehouse API ส่งข้อมูล JSON ที่อ่านไม่ได้')
  }
}

function parseProposal(value: unknown): Proposal {
  if (
    !isRecord(value) ||
    typeof value.id !== 'number' ||
    typeof value.status !== 'string' ||
    typeof value.project_name !== 'string'
  ) {
    throw new WarehouseApiError('รูปแบบข้อมูลข้อเสนอจาก API ไม่ถูกต้อง')
  }

  return {
    id: value.id,
    status: value.status,
    project_name: value.project_name,
    proposal_code: optionalString(value.proposal_code, 'proposal_code'),
    budget_year: optionalNumber(value.budget_year, 'budget_year'),
    proposal_type: optionalString(value.proposal_type, 'proposal_type'),
    responsible_unit: optionalString(value.responsible_unit, 'responsible_unit'),
    faculty_name: optionalString(value.faculty_name, 'faculty_name'),
    created_at: optionalString(value.created_at, 'created_at'),
    updated_at: optionalString(value.updated_at, 'updated_at'),
    submitted_at: optionalString(value.submitted_at, 'submitted_at'),
    approved_at: optionalString(value.approved_at, 'approved_at')
  }
}

function parsePage<T>(value: unknown, label: string, parseItem: (item: unknown) => T) {
  if (
    !isRecord(value) ||
    !isSafeInteger(value.total) ||
    !isSafeInteger(value.limit) ||
    !isSafeInteger(value.offset) ||
    !Array.isArray(value.items)
  ) {
    throw new WarehouseApiError(`รูปแบบผลการค้นหา${label}จาก API ไม่ถูกต้อง`)
  }

  return {
    total: value.total,
    limit: value.limit,
    offset: value.offset,
    items: value.items.map(parseItem)
  }
}

function parseProposalPage(value: unknown): ProposalSearchResult {
  return parsePage(value, 'ข้อเสนอ', parseProposal)
}

function parseDepartment(value: unknown): Department {
  if (!isRecord(value) || typeof value.departmentname !== 'string' || typeof value.departmentstatus !== 'number') {
    throw new WarehouseApiError('รูปแบบข้อมูลหน่วยงานจาก API ไม่ถูกต้อง')
  }

  return {
    departmentid: requiredIdentifier(value.departmentid, 'departmentid'),
    facultyid: requiredIdentifier(value.facultyid, 'facultyid'),
    departmentname: value.departmentname,
    departmentnameeng: optionalString(value.departmentnameeng, 'departmentnameeng'),
    departmentstatus: value.departmentstatus
  }
}

export async function searchProposals(filters: ProposalSearchFilters): Promise<ProposalSearchResult> {
  const data = await getWarehouseData('/api/v1/proposals/search', filters)

  return parseProposalPage(data)
}

export async function searchDepartments(filters: DepartmentSearchFilters): Promise<DepartmentSearchResult> {
  const data = await getWarehouseData('/api/v1/sys-departments', filters)

  return parsePage(data, 'หน่วยงาน', parseDepartment)
}

export async function getWarehouseHealth(): Promise<WarehouseHealth> {
  const data = await getWarehouseData('/health', {}, false)

  if (!isStringRecord(data)) throw new WarehouseApiError('รูปแบบ health response จาก API ไม่ถูกต้อง')

  return data
}

export async function readDataset(dataset: string, limit: number, offset: number): Promise<Record<string, unknown>> {
  const normalizedDataset = dataset.trim()

  if (!normalizedDataset || normalizedDataset.length > 100) {
    throw new WarehouseApiError('กรุณาระบุชื่อ dataset ไม่เกิน 100 ตัวอักษร')
  }

  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 1000) {
    throw new WarehouseApiError('จำนวนรายการต้องอยู่ระหว่าง 1 ถึง 1000')
  }

  if (!Number.isSafeInteger(offset) || offset < 0) {
    throw new WarehouseApiError('ตำแหน่งเริ่มต้นต้องเป็นจำนวนเต็มตั้งแต่ 0 ขึ้นไป')
  }

  const data = await getWarehouseData('/api/v1/data/' + encodeURIComponent(normalizedDataset), { limit, offset })

  if (!isRecord(data)) throw new WarehouseApiError('รูปแบบ dataset response จาก API ไม่ถูกต้อง')

  return data
}
