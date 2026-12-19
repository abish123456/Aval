import { isIP } from 'node:net'
import type { NextRequest } from 'next/server'

// ---------------------------------------------------------------------------
// Simple fixed-window rate limiter (in-memory, per server process).
//
// Good enough for a single Node server. On serverless or multiple instances
// each instance keeps its own counters — swap this for a shared store
// (Postgres table or Upstash Redis) before scaling out.
// ---------------------------------------------------------------------------

interface Bucket {
  count: number
  resetAt: number
}

const buckets = new Map<string, Bucket>()

export interface RateLimitResult {
  ok: boolean
  retryAfterSeconds: number
}

export function rateLimit(key: string, limit: number, windowMs: number): RateLimitResult {
  const now = Date.now()

  // Opportunistic cleanup so the map cannot grow without bound
  if (buckets.size > 10_000) {
    for (const [k, b] of buckets) if (b.resetAt <= now) buckets.delete(k)
  }

  const bucket = buckets.get(key)
  if (!bucket || bucket.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs })
    return { ok: true, retryAfterSeconds: 0 }
  }

  bucket.count += 1
  if (bucket.count > limit) {
    return { ok: false, retryAfterSeconds: Math.ceil((bucket.resetAt - now) / 1000) }
  }
  return { ok: true, retryAfterSeconds: 0 }
}

/** Forget a key completely (e.g. after a successful login). */
export function rateLimitReset(key: string): void {
  buckets.delete(key)
}

/** Give back one use of a key (never below zero). */
export function rateLimitRefund(key: string): void {
  const bucket = buckets.get(key)
  if (bucket && bucket.count > 0) bucket.count -= 1
}

// ---------------------------------------------------------------------------
// Client address
//
// A client can put anything it likes in X-Forwarded-For, so the LEFT-most
// value is not trustworthy. Every proxy that handles the request appends the
// address it saw to the RIGHT of the list, so the real client is the Nth
// entry from the right, where N is the number of proxies you run in front of
// the app (TRUSTED_PROXY_HOPS, default 1: Vercel, Cloudflare or a single
// nginx). Set it to 0 to ignore the headers entirely (every visitor then
// shares one bucket, so only do that for a quick local test).
//
// Next.js route handlers do not expose the socket address, so if the app is
// reachable directly with NO proxy in front, a client can still spoof the
// right-most value. Run it behind a proxy.
// ---------------------------------------------------------------------------

function trustedProxyHops(): number {
  const raw = process.env.TRUSTED_PROXY_HOPS
  if (raw === undefined || raw.trim() === '') return 1
  const n = Number.parseInt(raw, 10)
  return Number.isInteger(n) && n >= 0 && n <= 10 ? n : 1
}

function validIp(value: string | null | undefined): string | null {
  if (!value) return null
  const v = value.trim()
  return v.length > 0 && v.length <= 45 && isIP(v) !== 0 ? v : null
}

export function clientIp(req: NextRequest): string {
  const hops = trustedProxyHops()
  if (hops === 0) return 'unknown'

  const forwarded = req.headers.get('x-forwarded-for')
  if (forwarded) {
    const parts = forwarded.split(',').map((p) => p.trim()).filter(Boolean)
    const ip = validIp(parts[Math.max(0, parts.length - hops)])
    if (ip) return ip
  }
  return validIp(req.headers.get('x-real-ip')) ?? 'unknown'
}
