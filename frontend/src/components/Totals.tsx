import { rupees } from '../lib/format'
import type { Totals as T } from '../lib/types'

export default function TotalsBox({ totals, note }: { totals: T; note?: string }) {
  const row = (label: string, value: number, muted = false) => (
    <div className={`flex justify-between ${muted ? 'text-xs text-muted' : 'text-sm'}`}>
      <span>{label}</span>
      <span>{rupees(value, true)}</span>
    </div>
  )
  return (
    <div className="space-y-2">
      {row('Items (incl. GST)', totals.subtotal)}
      {row('Shipping', totals.shipping_fee)}
      {totals.cod_fee > 0 && row('COD handling', totals.cod_fee)}
      <div className="flex items-baseline justify-between border-t border-line pt-3 font-display text-2xl">
        <span>Total</span>
        <span>{rupees(totals.total, true)}</span>
      </div>
      <div className="space-y-1 bg-sand/70 p-3">
        {row('Taxable value', totals.taxable_value, true)}
        {totals.is_intra_state ? (
          <>
            {row('CGST', totals.cgst, true)}
            {row('SGST', totals.sgst, true)}
          </>
        ) : (
          row('IGST', totals.igst, true)
        )}
        {note && <p className="text-[11px] text-muted">{note}</p>}
      </div>
    </div>
  )
}
