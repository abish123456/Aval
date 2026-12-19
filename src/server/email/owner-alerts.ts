import { escapeHtml } from '@/src/server/api/html'
import { notifyOwner } from '@/src/server/email/outbox'

// Plain, short alerts for the shop owner. Customer-supplied text is always escaped.
// The customer's private order link and token are deliberately not included.

interface AlertEnquiry {
  token: string
  customerName: string
  customerPhone: string
  customerWhatsapp: string
  deliveryAddress: unknown
  items: unknown
  totalPaise: number
  couponCode?: string | null
  adminNotes?: string | null
}

const rupees = (paise: number) => `₹${(paise / 100).toLocaleString('en-IN')}`
const adminUrl = () => `${process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000'}/admin/enquiries`

function itemRows(items: unknown): string {
  if (!Array.isArray(items)) return ''
  return items
    .map((i) => {
      const it = (i ?? {}) as Record<string, unknown>
      const size = it.size ? ` (${escapeHtml(it.size)})` : ''
      const custom = it.customName ? `, name: ${escapeHtml(it.customName)}` : ''
      return `<li>${escapeHtml(it.productName)}${size} × ${escapeHtml(it.qty)}${custom}</li>`
    })
    .join('')
}

function place(addr: unknown): string {
  const a = (addr ?? {}) as Record<string, unknown>
  return [a.city, a.state].filter(Boolean).map(escapeHtml).join(', ')
}

function body(e: AlertEnquiry, heading: string, note?: string): string {
  return `<div style="font-family:sans-serif;max-width:560px">
<h3>${heading}</h3>
${note ? `<p>${note}</p>` : ''}
<p><strong>Customer:</strong> ${escapeHtml(e.customerName)}<br/>
<strong>Phone:</strong> ${escapeHtml(e.customerPhone)} &middot; <strong>WhatsApp:</strong> ${escapeHtml(e.customerWhatsapp)}<br/>
<strong>Deliver to:</strong> ${place(e.deliveryAddress)}<br/>
<strong>Total:</strong> ${rupees(e.totalPaise)}${e.couponCode ? ` (coupon ${escapeHtml(e.couponCode)})` : ''}</p>
<ul>${itemRows(e.items)}</ul>
<p><a href="${adminUrl()}">Open the admin orders page</a></p>
</div>`
}

export function alertNewOrder(e: AlertEnquiry): Promise<void> {
  return notifyOwner(
    `New order ${rupees(e.totalPaise)} from ${e.customerName}`,
    body(e, 'New order received', 'The customer has not paid yet. Chat with them on their private order page or WhatsApp.')
  )
}

export function alertPaymentReceived(e: AlertEnquiry, paymentId: string): Promise<void> {
  return notifyOwner(
    `Payment received ${rupees(e.totalPaise)} from ${e.customerName}`,
    body(e, 'Payment received', `Razorpay payment ${escapeHtml(paymentId)}. The order is now confirmed. Start handcrafting from the admin page.`)
  )
}

export function alertRefundRequired(e: AlertEnquiry, paymentId: string): Promise<void> {
  return notifyOwner(
    `REFUND REQUIRED ${rupees(e.totalPaise)} (${e.customerName})`,
    body(e, 'Refund required', `A payment (${escapeHtml(paymentId)}) arrived for an order that was already cancelled. Refund it in the Razorpay dashboard.`)
  )
}
