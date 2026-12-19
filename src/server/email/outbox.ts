import nodemailer from 'nodemailer'
import type { Transporter } from 'nodemailer'
import { after } from 'next/server'
import { prisma } from '@/lib/db'

// ---------------------------------------------------------------------------
// EmailOutbox helpers. Mail is written to the table first (so nothing is lost if
// SMTP is down) and then sent right after the response is returned. The cron
// route calls drainOutbox() too, as a retry path.
// ---------------------------------------------------------------------------

let transporter: Transporter | null = null

function getTransporter(): Transporter | null {
  if (!process.env.SMTP_HOST) return null
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: parseInt(process.env.SMTP_PORT ?? '2525'),
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    })
  }
  return transporter
}

/** Address that receives order/payment alerts: OWNER_NOTIFY_EMAIL, else the EMAIL_FROM mailbox. */
export function ownerEmail(): string | null {
  const v = (process.env.OWNER_NOTIFY_EMAIL || process.env.EMAIL_FROM || '').trim()
  return v || null
}

/** Header values must be one line. */
export function oneLine(value: string): string {
  return value.replace(/[\r\n]+/g, ' ').trim()
}

export interface DrainResult {
  sent: number
  failed: number
  skipped?: 'smtp-not-configured'
}

/**
 * Send up to `limit` unsent emails. Each row is claimed with a conditional
 * update before sending, so a cron run and a post-response send can overlap
 * without sending the same message twice.
 */
export async function drainOutbox(limit = 20): Promise<DrainResult> {
  const mailer = getTransporter()
  if (!mailer) {
    // Do not burn the retry budget while mail is not configured at all.
    return { sent: 0, failed: 0, skipped: 'smtp-not-configured' }
  }

  const pending = await prisma.emailOutbox.findMany({
    where: { sentAt: null, attempts: { lt: 3 } },
    take: limit,
    orderBy: { createdAt: 'asc' },
  })

  let sent = 0
  let failed = 0
  for (const email of pending) {
    const claimed = await prisma.emailOutbox.updateMany({
      where: { id: email.id, sentAt: null, attempts: email.attempts },
      data: { attempts: { increment: 1 } },
    })
    if (claimed.count === 0) continue // another worker has it

    try {
      await mailer.sendMail({
        from: process.env.EMAIL_FROM,
        to: email.to,
        subject: email.subject,
        html: email.htmlBody,
      })
      await prisma.emailOutbox.update({ where: { id: email.id }, data: { sentAt: new Date(), lastError: null } })
      sent++
    } catch (err) {
      await prisma.emailOutbox.update({
        where: { id: email.id },
        data: { lastError: err instanceof Error ? err.message : String(err) },
      })
      failed++
    }
  }
  return { sent, failed }
}

/** Send pending mail after the current response has been returned. Never throws. */
export function flushOutboxSoon(): void {
  const run = async () => {
    try {
      await drainOutbox()
    } catch (err) {
      console.error('[email outbox] drain failed', err)
    }
  }
  try {
    after(run)
  } catch {
    // Not inside a request (scripts, tests): fire and forget.
    void run()
  }
}

/** Queue one email to the owner and try to send it straight away. Never throws. */
export async function notifyOwner(subject: string, htmlBody: string): Promise<void> {
  try {
    const to = ownerEmail()
    if (!to) {
      console.warn('[notify] OWNER_NOTIFY_EMAIL / EMAIL_FROM not set: owner alert not queued:', subject)
      return
    }
    await prisma.emailOutbox.create({ data: { to, subject: oneLine(subject), htmlBody } })
    flushOutboxSoon()
  } catch (err) {
    console.error('[notify] could not queue owner alert', err)
  }
}
