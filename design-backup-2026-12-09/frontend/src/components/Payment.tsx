import { useMutation } from '@tanstack/react-query'
import { api } from '../lib/api'
import { rupees } from '../lib/format'
import type { Order, PaymentInfo } from '../lib/types'
import { ErrorNote, Modal, Notice } from './ui'

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void }
  }
}

function loadRazorpay(): Promise<boolean> {
  if (window.Razorpay) return Promise.resolve(true)
  return new Promise((resolve) => {
    const s = document.createElement('script')
    s.src = 'https://checkout.razorpay.com/v1/checkout.js'
    s.onload = () => resolve(true)
    s.onerror = () => resolve(false)
    document.body.appendChild(s)
  })
}

/** Opens Razorpay Checkout; resolves with the verified order, or null if the shopper closed the window. */
export async function openRazorpay(order: Order, payment: PaymentInfo): Promise<Order | null> {
  if (!(await loadRazorpay()) || !window.Razorpay) {
    throw new Error('Could not load the payment window. Check your connection and try again.')
  }
  return new Promise((resolve, reject) => {
    const rzp = new window.Razorpay!({
      key: payment.key_id,
      amount: payment.amount,
      currency: payment.currency,
      name: payment.name,
      order_id: payment.razorpay_order_id,
      prefill: payment.prefill,
      theme: { color: '#7A1F2B' },
      handler: (r: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) =>
        api.post<Order>('/api/payments/verify', { order_number: order.order_number, ...r }).then(resolve, reject),
      modal: { ondismiss: () => resolve(null) },
    })
    rzp.open()
  })
}

export function MockPaymentModal({
  order,
  payment,
  onDone,
}: {
  order: Order | null
  payment: PaymentInfo | null
  onDone: (o: Order | null) => void
}) {
  const confirm = useMutation({
    mutationFn: (succeed: boolean) =>
      api.post<Order>('/api/payments/mock-confirm', { order_number: order!.order_number, access_token: order!.access_token, succeed }),
    onSuccess: (o) => onDone(o),
  })
  return (
    <Modal open={!!order && !!payment} onClose={() => onDone(null)} title="Sandbox payment">
      <Notice tone="warn">Razorpay keys aren't configured, so this simulates the payment window. No money moves.</Notice>
      <p className="mt-4 text-sm">
        Order {order?.order_number} · {payment && rupees(payment.amount, true)}
      </p>
      <div className="mt-4 flex gap-2">
        <button className="btn-primary flex-1" onClick={() => confirm.mutate(true)} disabled={confirm.isPending}>
          Simulate success
        </button>
        <button className="btn-outline flex-1" onClick={() => confirm.mutate(false)} disabled={confirm.isPending}>
          Simulate failure
        </button>
      </div>
      <div className="mt-2">
        <ErrorNote error={confirm.error} />
      </div>
    </Modal>
  )
}
