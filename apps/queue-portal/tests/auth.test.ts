import assert from 'node:assert/strict'
import test from 'node:test'

import { current } from '../src/server/auth'

test('unauthenticated production requests do not initialize the database pool', async () => {
  const originalNodeEnv = Reflect.get(process.env, 'NODE_ENV')
  const originalDatabaseUrl = Reflect.get(process.env, 'DATABASE_URL')

  Reflect.set(process.env, 'NODE_ENV', 'production')
  Reflect.deleteProperty(process.env, 'DATABASE_URL')

  try {
    assert.equal(await current(), null)
  } finally {
    if (originalNodeEnv === undefined) Reflect.deleteProperty(process.env, 'NODE_ENV')
    else Reflect.set(process.env, 'NODE_ENV', originalNodeEnv)

    if (originalDatabaseUrl === undefined) Reflect.deleteProperty(process.env, 'DATABASE_URL')
    else Reflect.set(process.env, 'DATABASE_URL', originalDatabaseUrl)
  }
})
