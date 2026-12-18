import assert from 'node:assert/strict'
import { createServer } from 'node:net'
import { createInterface } from 'node:readline'
import test from 'node:test'

import pg from 'pg'

import { deliverNext, smtpTransport } from '../scripts/email-outbox.mjs'

test('SMTP retries deferred deliveries, sends once after recovery, and stops after five failures', async () => {
  const url = new URL(process.env.DATABASE_URL)
  assert.equal(url.hostname, '127.0.0.1')
  assert.equal(url.username, 'portal_dev')
  assert.equal(url.port, '55472')
  const db = new pg.Pool({ connectionString: url.href, max: 1, idleTimeoutMillis: 0 })
  const messages = []
  let rejectRecipient = true
  const smtp = createServer(socket => {
    socket.write('220 localhost ready\r\n')
    let data = null
    createInterface({ input: socket, crlfDelay: Infinity }).on('line', line => {
      if (data !== null) {
        if (line !== '.') {
          data.push(line)
          return
        }
        messages.push(data.join('\n'))
        data = null
      } else if (line === 'DATA') {
        data = []
        socket.write('354 send message\r\n')
        return
      } else if (line.startsWith('RCPT TO:') && rejectRecipient) {
        socket.write('451 try later\r\n')
        return
      } else if (line === 'QUIT') {
        socket.end('221 bye\r\n')
        return
      }
      socket.write('250 OK\r\n')
    })
  })

  try {
    await new Promise((resolve, reject) => smtp.once('error', reject).listen(0, '127.0.0.1', resolve))
    const from = 'portal@example.invalid'
    const transport = smtpTransport({ SMTP_HOST: '127.0.0.1', SMTP_PORT: smtp.address().port, SMTP_FROM: from })
    // A single DB session keeps the temporary queue isolated from all other tests and workers.
    await db.query('CREATE TEMP TABLE email_outbox (LIKE public.email_outbox INCLUDING ALL)')
    const enqueue = async () => (await db.query(
      "INSERT INTO email_outbox(recipient,event_type,subject,body_text) VALUES('qa@example.invalid','create','MSU-ReQuest QA','Test message') RETURNING id"
    )).rows[0].id
    const state = async id => (await db.query('SELECT * FROM email_outbox WHERE id=$1', [id])).rows[0]
    const makeDue = id => db.query('UPDATE email_outbox SET next_attempt_at=now() WHERE id=$1', [id])
    const send = () => deliverNext(db, transport, from)
    const id = await enqueue()
    assert.equal(await send(), true)
    const deferred = await state(id)
    assert.equal(deferred.status, 'PENDING')
    assert.equal(deferred.attempts, 1)
    assert.match(deferred.last_error, /451/)
    assert.ok(deferred.next_attempt_at > deferred.created_at)
    assert.equal(await send(), false)

    rejectRecipient = false
    await makeDue(id)
    assert.equal(await send(), true)
    const sent = await state(id)
    assert.equal(sent.status, 'SENT')
    assert.equal(sent.attempts, 2)
    assert.ok(sent.sent_at)
    assert.equal(sent.last_error, null)
    assert.equal(await send(), false)
    assert.equal(messages.length, 1)
    assert.match(messages[0], /Subject: MSU-ReQuest QA/)
    assert.match(messages[0], /Test message/)

    rejectRecipient = true
    const failedId = await enqueue()
    for (let i = 0; i < 5; i++) {
      await makeDue(failedId)
      assert.equal(await send(), true)
    }
    const failed = await state(failedId)
    assert.equal(failed.status, 'FAILED')
    assert.equal(failed.attempts, 5)
    await makeDue(failedId)
    assert.equal(await send(), false)
  } finally {
    await db.end()
    await new Promise(resolve => smtp.close(resolve))
  }
})
