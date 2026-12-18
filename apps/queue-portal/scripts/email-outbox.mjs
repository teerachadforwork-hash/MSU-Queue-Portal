import nodemailer from 'nodemailer'

export function smtpTransport(env) {
  if (!env.SMTP_HOST && !env.SMTP_FROM) return null
  if (!env.SMTP_HOST || !env.SMTP_FROM) throw new Error('Set both SMTP_HOST and SMTP_FROM')
  if (Boolean(env.SMTP_USER) !== Boolean(env.SMTP_PASS)) throw new Error('Set both SMTP_USER and SMTP_PASS')

  const port = Number(env.SMTP_PORT || 587)
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid SMTP_PORT')

  return nodemailer.createTransport({
    host: env.SMTP_HOST,
    port,
    secure: env.SMTP_SECURE ? env.SMTP_SECURE === 'true' : port === 465,
    auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined,
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 30000
  })
}

// Hold only the outbox row lock during SMTP. A stopped worker releases the row for retry.
export async function deliverNext(pool, transport, from) {
  const db = await pool.connect()

  try {
    await db.query('BEGIN')
    const { rows: [mail] } = await db.query(
      `SELECT * FROM email_outbox WHERE status='PENDING' AND next_attempt_at<=now()
       ORDER BY next_attempt_at,id LIMIT 1 FOR UPDATE SKIP LOCKED`
    )
    if (mail) {
      let failure = null
      try {
        await transport.sendMail({
          from,
          to: { name: '', address: mail.recipient },
          subject: mail.subject,
          text: mail.body_text,
          html: mail.body_html || undefined,
          messageId: '<' + mail.created_at.getTime() + '.' + mail.id + '@msu-request.local>'
        })
      } catch (error) {
        failure = String(error.message || error).slice(0, 1000)
      }

      if (failure === null) {
        await db.query(
          "UPDATE email_outbox SET attempts=attempts+1,status='SENT',sent_at=now(),last_error=NULL WHERE id=$1", [mail.id]
        )
      } else {
        await db.query(
          `UPDATE email_outbox SET attempts=attempts+1,last_error=$2,
           status=CASE WHEN attempts+1>=5 THEN 'FAILED' ELSE 'PENDING' END,
           next_attempt_at=now()+interval '1 minute'*power(2,least(attempts,4)) WHERE id=$1`,
          [mail.id, failure]
        )
      }
    }
    await db.query('COMMIT')

    return Boolean(mail)
  } catch (error) {
    await db.query('ROLLBACK')
    throw error
  } finally {
    db.release()
  }
}
