import { useQuery } from '@tanstack/react-query'
import { Check } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/auth'
import { useCart } from '../context/cart'
import { api } from '../lib/api'
import { rupees, STANDARD_SIZES } from '../lib/format'
import type { Customization, MeasurementProfile, ProductDetail } from '../lib/types'
import MeasurementForm, { emptyMeasurements, MeasurementGuide, parseMeasurements, toDraft } from './MeasurementForm'
import { Drawer, ErrorNote, Field } from './ui'

// Display only: the server re-prices every line. Defaults cover the moment before /api/store/fees loads.
interface Fees {
  fall_pico_fee: number
  blouse_unstitched_fee: number
  blouse_standard_fee: number
  blouse_custom_fee: number
  custom_fit_fee: number
}
const DEFAULT_FEES: Fees = { fall_pico_fee: 15000, blouse_unstitched_fee: 0, blouse_standard_fee: 80000, blouse_custom_fee: 120000, custom_fit_fee: 50000 }

type BlouseOption = NonNullable<Customization['blouse_option']>

export default function CustomizeDrawer({
  product,
  variantId,
  open,
  onClose,
}: {
  product: ProductDetail
  variantId: string | null
  open: boolean
  onClose: () => void
}) {
  const { user } = useAuth()
  const { addItem, setDrawerOpen } = useCart()
  const isSaree = product.category === 'SAREE'
  const [fallPico, setFallPico] = useState(true)
  const [blouse, setBlouse] = useState<BlouseOption>('UNSTITCHED')
  const [blouseSize, setBlouseSize] = useState('M')
  const [fit, setFit] = useState<'STANDARD' | 'CUSTOM'>('STANDARD')
  const [draft, setDraft] = useState(emptyMeasurements())
  const [profileId, setProfileId] = useState<string>('')
  const [saveAs, setSaveAs] = useState('')
  const [notes, setNotes] = useState('')
  const [focus, setFocus] = useState<string>()
  const [error, setError] = useState<unknown>(null)
  const [busy, setBusy] = useState(false)
  const feeQuery = useQuery({ queryKey: ['fees'], queryFn: () => api.get<Fees>('/api/store/fees'), staleTime: 5 * 60_000 })
  const fees = feeQuery.data ?? DEFAULT_FEES

  const profiles = useQuery({
    queryKey: ['measurements'],
    queryFn: () => api.get<MeasurementProfile[]>('/api/measurements'),
    enabled: !!user && open,
  })

  useEffect(() => {
    if (!open) setError(null)
  }, [open])

  const needsMeasurements = isSaree ? blouse === 'CUSTOM_FIT' : fit === 'CUSTOM'
  const addon = isSaree
    ? (fallPico ? fees.fall_pico_fee : 0) +
      ({ NONE: 0, UNSTITCHED: fees.blouse_unstitched_fee, STANDARD_SIZE: fees.blouse_standard_fee, CUSTOM_FIT: fees.blouse_custom_fee }[blouse])
    : fit === 'CUSTOM' ? fees.custom_fit_fee : 0

  const pickProfile = (id: string) => {
    setProfileId(id)
    const p = profiles.data?.find((x) => x.id === id)
    if (p) setDraft(toDraft(p))
  }

  const submit = async () => {
    if (!variantId) return setError(new Error('Choose a size first'))
    setBusy(true)
    setError(null)
    try {
      const customization: Customization = {}
      if (isSaree) {
        customization.fall_pico = fallPico
        customization.blouse_option = blouse
        if (blouse === 'STANDARD_SIZE') customization.blouse_size = blouseSize
      } else {
        customization.fit_type = fit
      }
      if (needsMeasurements) {
        const parsed = parseMeasurements(draft)
        if (typeof parsed === 'string') throw new Error(parsed)
        customization.measurements = parsed
        const chosen = profiles.data?.find((p) => p.id === profileId)
        customization.profile_name = chosen?.name ?? (saveAs.trim() || undefined)
        if (user && saveAs.trim() && !chosen) {
          await api.post('/api/measurements', { name: saveAs.trim(), notes: '', ...parsed })
          profiles.refetch()
        }
      }
      if (notes.trim()) customization.notes = notes.trim()
      await addItem({ product_id: product.id, variant_id: variantId, customization })
      onClose()
      setDrawerOpen(true)
    } catch (e) {
      setError(e)
    } finally {
      setBusy(false)
    }
  }

  const Option = ({ active, onClick, title, sub }: { active: boolean; onClick: () => void; title: string; sub: string }) => (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`flex w-full items-start justify-between border px-4 py-3.5 text-left transition duration-300 ${active ? 'border-maroon-700 bg-white shadow-[inset_3px_0_0_var(--color-maroon-700)]' : 'border-line hover:border-maroon-500 hover:bg-white/60'}`}
    >
      <div>
        <p className="text-[15px] font-medium">{title}</p>
        <p className="text-xs text-muted">{sub}</p>
      </div>
      {active && <Check size={18} className="text-maroon-700" />}
    </button>
  )

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title={isSaree ? 'Finish your saree' : 'Choose your fit'}
      footer={
        <div className="space-y-3">
          <ErrorNote error={error} />
          <div className="flex items-end justify-between">
            <span className="text-[11px] tracking-[0.18em] text-muted uppercase">Total for this piece</span>
            <span className="font-display text-3xl text-ink">{rupees(product.price + addon)}</span>
          </div>
          <button className="btn-primary w-full" disabled={busy} onClick={submit}>
            {busy ? 'Adding…' : 'Add to bag'}
          </button>
        </div>
      }
    >
      <div className="space-y-6">
        {isSaree ? (
          <>
            <section>
              <h3 className="mb-3 text-xs tracking-[0.24em] text-gold-700 uppercase">Atelier finishing</h3>
              <Option active={fallPico} onClick={() => setFallPico(!fallPico)} title={`Add Fall & Pico (+${rupees(fees.fall_pico_fee)})`} sub="Ready to drape on arrival: fall stitched at the hem and pico on the edges." />
            </section>
            <section className="space-y-2">
              <h3 className="text-xs tracking-[0.24em] text-gold-700 uppercase">Blouse</h3>
              <Option active={blouse === 'UNSTITCHED'} onClick={() => setBlouse('UNSTITCHED')} title="Unstitched blouse piece" sub="The blouse fabric is cut from the saree and sent as is." />
              <Option active={blouse === 'STANDARD_SIZE'} onClick={() => setBlouse('STANDARD_SIZE')} title={`Stitched in a standard size (+${rupees(fees.blouse_standard_fee)})`} sub="Classic round neck, short sleeves, padded on request in notes." />
              {blouse === 'STANDARD_SIZE' && (
                <div className="flex flex-wrap gap-2 pl-1">
                  {STANDARD_SIZES.map((s) => (
                    <button key={s} className={`chip ${blouseSize === s ? 'border-maroon-700 bg-maroon-700 text-ivory' : ''}`} onClick={() => setBlouseSize(s)}>
                      {s}
                    </button>
                  ))}
                </div>
              )}
              <Option active={blouse === 'CUSTOM_FIT'} onClick={() => setBlouse('CUSTOM_FIT')} title={`Custom-fit blouse (+${rupees(fees.blouse_custom_fee)})`} sub="Stitched to your measurements by our master tailor." />
            </section>
          </>
        ) : (
          <section className="space-y-2">
            <Option active={fit === 'STANDARD'} onClick={() => setFit('STANDARD')} title="Standard size" sub="Uses the size you picked. Inner seams carry an alteration margin." />
            {product.supports_custom_fit && (
              <Option active={fit === 'CUSTOM'} onClick={() => setFit('CUSTOM')} title={`Custom fit (+${rupees(fees.custom_fit_fee)})`} sub="Cut and stitched to your measurements." />
            )}
          </section>
        )}

        {needsMeasurements && (
          <section className="space-y-3">
            <h3 className="text-xs tracking-[0.24em] text-gold-700 uppercase">Your measurements</h3>
            {user ? (
              profiles.data && profiles.data.length > 0 && (
                <Field label="Use a saved profile">
                  <select className="input" value={profileId} onChange={(e) => pickProfile(e.target.value)}>
                    <option value="">Enter new measurements</option>
                    {profiles.data.map((p) => (
                      <option key={p.id} value={p.id}>{p.name}</option>
                    ))}
                  </select>
                </Field>
              )
            ) : (
              <p className="text-xs text-muted">
                <Link to="/login" className="underline">Sign in</Link> to save and reuse measurements for you and your family.
              </p>
            )}
            <div className="grid grid-cols-[1fr_110px] gap-4">
              <MeasurementForm value={draft} onChange={(v) => { setDraft(v); setProfileId('') }} onFocusField={setFocus} />
              <div className="h-48 border border-line bg-white p-1"><MeasurementGuide highlight={focus} /></div>
            </div>
            <Link to="/measurement-guide" target="_blank" className="text-xs text-maroon-700 underline">How to measure</Link>
            {user && !profileId && (
              <Field label="Save as profile (optional)" hint="For example: Me, Amma, Priya">
                <input className="input" value={saveAs} onChange={(e) => setSaveAs(e.target.value)} maxLength={80} />
              </Field>
            )}
          </section>
        )}

        <Field label="Notes for the tailor (optional)">
          <textarea className="input min-h-20" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} placeholder="Neck style, sleeve length, padding, latkans…" />
        </Field>
      </div>
    </Drawer>
  )
}
