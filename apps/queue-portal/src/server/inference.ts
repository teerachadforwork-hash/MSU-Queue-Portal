import type { DB } from './db'
import { rows } from './db'
import { fallback, priorities } from '../domain/model'
import type { Person, Priority } from '../domain/model'

export interface Prediction {
  priority: Priority
  version: string
  confidence: number | null
  error: string | null
}

export function reducedText(text: string, person: Person) {
  let result = text
    .normalize('NFC')
    .replace(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/gi, ' ')
    .replace(/(?:\+?66|0)[\d\s()-]{8,14}\d/g, ' ')
    .replace(/\b\d{13}\b/g, ' ')

  for (const value of [
    person.name,
    person.id,
    person.faculty_name,
    person.department_name,
    person.phone,
    person.email
  ]) {
    if (value) result = result.replaceAll(value, ' ')
  }

  
return result.replace(/\s+/g, ' ').trim()
}

export async function predict(db: DB, person: Person, subject: string, description: string): Promise<Prediction> {
  const input = { subject: reducedText(subject, person), description: reducedText(description, person) }
  const [active] = await rows<{ version: string }>('SELECT version FROM model_version WHERE enabled', [], db)
  let error: string | null = null

  if (active) {
    try {
      const endpoint = process.env.AI_MODEL_URL

      if (!endpoint) throw new Error('unconfigured')

      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ version: active.version, ...input }),
        signal: AbortSignal.timeout(1800),
        redirect: 'error',
        cache: 'no-store'
      })

      if (!response.ok) throw new Error('inference')
      const result = (await response.json()) as { version?: string; priority?: Priority; confidence?: number }

      if (
        result.version !== active.version ||
        !result.priority ||
        !Object.hasOwn(priorities, result.priority) ||
        typeof result.confidence !== 'number' ||
        !Number.isFinite(result.confidence) ||
        result.confidence < 0 ||
        result.confidence > 1
      )
        throw new Error('response')
      
return { version: active.version, priority: result.priority, confidence: result.confidence, error: null }
    } catch {
      error = 'INFERENCE_UNAVAILABLE: ' + active.version
    }
  }

  
return {
    version: 'rules-v1',
    priority: await fallback.classify(input.subject, input.description),
    confidence: null,
    error
  }
}

export async function savePrediction(db: DB, id: string, r: Prediction) {
  await db.query('INSERT INTO prediction(request_id,version,priority,confidence,error_code) VALUES($1,$2,$3,$4,$5)', [
    id,
    r.version,
    r.priority,
    r.confidence,
    r.error
  ])
}
