import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowUp, Plus, Sparkles, Trash2, Upload } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Badge, ErrorNote, Field, Notice, PageLoader } from '../../components/ui'
import { api, request } from '../../lib/api'
import { CATEGORY_SINGULAR, rupees, STANDARD_SIZES } from '../../lib/format'
import type { AdminProduct, Category } from '../../lib/types'
import { AdminTitle } from './AdminLayout'

const CATEGORIES = Object.keys(CATEGORY_SINGULAR) as Category[]
const FABRICS = ['Banarasi', 'Chanderi', 'Mulmul', 'Georgette', 'Silk']
const CRAFTS = ['Zari', 'Chikankari', 'Kalamkari', 'Bandhani']
const OCCASIONS = ['Bridal', 'Wedding', 'Festive', 'Everyday', 'Party']

export function AdminProducts() {
  const [q, setQ] = useState('')
  const { data, isLoading, error } = useQuery({ queryKey: ['admin', 'products', q], queryFn: () => api.get<AdminProduct[]>('/api/admin/products', { q }) })
  return (
    <div>
      <AdminTitle title="Catalog & inventory" sub="Products, sizes and stock, one-of-one pieces and tags">
        <Link to="/admin/products/new" className="btn-primary"><Plus size={16} /> New product</Link>
      </AdminTitle>
      <input className="input mb-4 max-w-xs" placeholder="Search name or SKU" value={q} onChange={(e) => setQ(e.target.value)} />
      <ErrorNote error={error} />
      {isLoading ? <PageLoader /> : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[800px] text-sm">
            <thead className="bg-sand/60 text-left text-xs text-muted uppercase">
              <tr>{['', 'Product', 'Category', 'Tags', 'Price', 'Stock', 'Status'].map((h) => <th key={h} className="p-3">{h}</th>)}</tr>
            </thead>
            <tbody>
              {(data ?? []).map((p) => {
                const stock = p.variants.reduce((n, v) => n + v.stock, 0)
                return (
                  <tr key={p.id} className="border-t border-ink/5 hover:bg-sand/30">
                    <td className="p-2"><div className="h-14 w-11 overflow-hidden rounded bg-sand">{p.images[0] && <img src={p.images[0].url} alt="" className="h-full w-full object-cover" />}</div></td>
                    <td className="p-3"><Link to={`/admin/products/${p.id}`} className="font-medium text-maroon-700 hover:underline">{p.name}</Link><p className="text-xs text-muted">{p.sku}</p></td>
                    <td className="p-3">{CATEGORY_SINGULAR[p.category]}</td>
                    <td className="p-3 text-xs">{p.fabric} · {p.craft} · {p.occasion}{p.is_one_of_one && <> · <Badge tone="gold">1 of 1</Badge></>}</td>
                    <td className="p-3">{rupees(p.price)}</td>
                    <td className={`p-3 font-semibold ${stock === 0 ? 'text-red-700' : stock <= 2 ? 'text-gold-700' : ''}`}>{stock}</td>
                    <td className="p-3">{p.is_active ? <Badge tone="green">Live</Badge> : <Badge>Archived</Badge>}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

type Draft = Omit<AdminProduct, 'id' | 'slug' | 'images' | 'variants' | 'price' | 'compare_at_price'> & {
  price: string
  compare_at_price: string
  variants: { id?: string; size: string; stock: number }[]
}

const blank: Draft = {
  sku: '', name: '', description: '', category: 'SAREE', fabric: 'Silk', craft: 'Zari', occasion: 'Festive', color: '', color_hex: '#8B1E3F',
  price: '', compare_at_price: '', dispatch_type: 'READY_TO_SHIP', dispatch_days: 2, is_one_of_one: false, wash_care: '', fabric_notes: '',
  alteration_notes: '', gst_rule: 'FLAT_5', hsn_code: '5007', weight_grams: 800, supports_custom_fit: false, is_active: true, is_featured: false,
  is_new_arrival: true, collection: 'Festive', variants: [{ size: 'FREE', stock: 1 }],
}

function toDraft(p: AdminProduct): Draft {
  return { ...p, price: String(p.price / 100), compare_at_price: p.compare_at_price ? String(p.compare_at_price / 100) : '', variants: p.variants.map((v) => ({ ...v })) }
}

export function AdminProductEdit() {
  const { id } = useParams()
  const isNew = id === 'new'
  const navigate = useNavigate()
  const qc = useQueryClient()
  const product = useQuery({ queryKey: ['admin', 'product', id], queryFn: () => api.get<AdminProduct>(`/api/admin/products/${id}`), enabled: !isNew })
  const [d, setD] = useState<Draft>(blank)
  const [saved, setSaved] = useState(false)
  useEffect(() => {
    if (product.data) setD(toDraft(product.data))
  }, [product.data])

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((x) => ({ ...x, [k]: v }))
  const onCategory = (c: Category) =>
    setD((x) => ({
      ...x,
      category: c,
      gst_rule: c === 'SAREE' ? 'FLAT_5' : 'APPAREL_SLAB',
      hsn_code: c === 'SAREE' ? '5007' : c === 'KURTI' ? '6211' : '6204',
      supports_custom_fit: c !== 'SAREE',
      variants: c === 'SAREE' ? [{ size: 'FREE', stock: x.variants[0]?.stock ?? 1 }] : x.variants.some((v) => v.size !== 'FREE') ? x.variants : STANDARD_SIZES.map((s) => ({ size: s, stock: 2 })),
    }))

  const save = useMutation({
    mutationFn: () => {
      const body = {
        ...d,
        price: Math.round(Number(d.price) * 100),
        compare_at_price: d.compare_at_price ? Math.round(Number(d.compare_at_price) * 100) : null,
      }
      return isNew ? api.post<AdminProduct>('/api/admin/products', body) : api.put<AdminProduct>(`/api/admin/products/${id}`, body)
    },
    onSuccess: (p) => {
      qc.setQueryData(['admin', 'product', p.id], p)
      qc.invalidateQueries({ queryKey: ['admin', 'products'] })
      qc.invalidateQueries({ queryKey: ['products'] })
      setSaved(true)
      setTimeout(() => setSaved(false), 2500)
      if (isNew) navigate(`/admin/products/${p.id}`, { replace: true })
    },
  })
  const archive = useMutation({ mutationFn: () => api.del(`/api/admin/products/${id}`), onSuccess: () => navigate('/admin/products') })

  if (!isNew && product.isLoading) return <PageLoader />
  const submit = (e: FormEvent) => {
    e.preventDefault()
    save.mutate()
  }
  const text = (k: keyof Draft, label: string, props: Record<string, unknown> = {}) => (
    <Field label={label}><input className="input" value={String(d[k] ?? '')} onChange={(e) => set(k, e.target.value as never)} {...props} /></Field>
  )
  const options = (k: keyof Draft, label: string, values: string[]) => (
    <Field label={label}>
      <input className="input" list={`${k}-list`} value={String(d[k] ?? '')} onChange={(e) => set(k, e.target.value as never)} required />
      <datalist id={`${k}-list`}>{values.map((v) => <option key={v} value={v} />)}</datalist>
    </Field>
  )

  return (
    <form onSubmit={submit} className="space-y-6">
      <AdminTitle title={isNew ? 'New product' : d.name} sub={isNew ? undefined : `SKU ${d.sku}`}>
        <div className="flex gap-2">
          {!isNew && product.data?.is_active && <a className="btn-outline" href={`/p/${product.data.slug}`} target="_blank" rel="noreferrer">View live</a>}
          {!isNew && <Link to={`/admin/studio?product=${id}`} className="btn-outline"><Sparkles size={16} /> AI Studio</Link>}
          <button className="btn-primary" disabled={save.isPending}>{save.isPending ? 'Saving…' : 'Save'}</button>
        </div>
      </AdminTitle>
      {saved && <Notice tone="success">Saved.</Notice>}
      <ErrorNote error={save.error} />

      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <div className="space-y-6">
          <section className="card grid gap-4 p-5 sm:grid-cols-2">
            {text('name', 'Name', { required: true })}
            {text('sku', 'SKU', { required: true })}
            <Field label="Category">
              <select className="input" value={d.category} onChange={(e) => onCategory(e.target.value as Category)}>
                {CATEGORIES.map((c) => <option key={c} value={c}>{CATEGORY_SINGULAR[c]}</option>)}
              </select>
            </Field>
            {options('collection', 'Collection', ['Bridal', 'Festive', 'Handloom'])}
            {options('fabric', 'Fabric', FABRICS)}
            {options('craft', 'Craft / work', CRAFTS)}
            {options('occasion', 'Occasion', OCCASIONS)}
            <div className="grid grid-cols-[1fr_60px] gap-2">
              {text('color', 'Colour name', { required: true })}
              <Field label="Swatch"><input type="color" className="h-[38px] w-full rounded-lg border border-ink/15" value={d.color_hex} onChange={(e) => set('color_hex', e.target.value)} /></Field>
            </div>
            <div className="sm:col-span-2">
              <Field label="Description"><textarea className="input min-h-28" value={d.description} onChange={(e) => set('description', e.target.value)} /></Field>
            </div>
            <Field label="Fabric notes (also printed on tailor job sheets)"><textarea className="input min-h-20" value={d.fabric_notes} onChange={(e) => set('fabric_notes', e.target.value)} /></Field>
            <Field label="Wash & care"><textarea className="input min-h-20" value={d.wash_care} onChange={(e) => set('wash_care', e.target.value)} /></Field>
            <div className="sm:col-span-2">
              <Field label="Inner alteration margin notes"><input className="input" value={d.alteration_notes} onChange={(e) => set('alteration_notes', e.target.value)} placeholder="e.g. 2-inch seam allowance at bust, waist and hip" /></Field>
            </div>
          </section>

          <section className="card space-y-3 p-5">
            <div className="flex items-center justify-between">
              <p className="font-medium">Sizes & stock</p>
              <button type="button" className="btn-ghost text-xs" onClick={() => set('variants', [...d.variants, { size: '', stock: 0 }])}><Plus size={14} /> Add size</button>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {d.variants.map((v, i) => (
                <div key={i} className="flex items-center gap-1 rounded-lg border border-ink/10 p-2">
                  <input className="input w-16 px-2" value={v.size} onChange={(e) => set('variants', d.variants.map((x, j) => (j === i ? { ...x, size: e.target.value.toUpperCase() } : x)))} aria-label="Size" />
                  <input className="input w-16 px-2" type="number" min={0} value={v.stock} onChange={(e) => set('variants', d.variants.map((x, j) => (j === i ? { ...x, stock: Number(e.target.value) } : x)))} aria-label="Stock" />
                  {d.variants.length > 1 && <button type="button" onClick={() => set('variants', d.variants.filter((_, j) => j !== i))} aria-label="Remove size"><Trash2 size={14} className="text-muted" /></button>}
                </div>
              ))}
            </div>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="accent-maroon-700" checked={d.is_one_of_one} onChange={(e) => set('is_one_of_one', e.target.checked)} /> One-of-one piece (single size, stock 0 or 1; held for 10 minutes while a shopper checks out)</label>
          </section>

          {!isNew && product.data && <ImageManager product={product.data} />}
        </div>

        <aside className="space-y-6">
          <section className="card space-y-4 p-5">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Price ₹ (incl. GST)"><input className="input" required inputMode="decimal" value={d.price} onChange={(e) => set('price', e.target.value)} /></Field>
              <Field label="MRP ₹ (optional)"><input className="input" inputMode="decimal" value={d.compare_at_price} onChange={(e) => set('compare_at_price', e.target.value)} /></Field>
            </div>
            <Field label="GST rule" hint="Apparel: 5% up to ₹2,500 a piece, 18% above. Sarees as fabric: 5%. Confirm with your CA.">
              <select className="input" value={d.gst_rule} onChange={(e) => set('gst_rule', e.target.value as Draft['gst_rule'])}>
                <option value="APPAREL_SLAB">Apparel slab (5% / 18%)</option>
                <option value="FLAT_5">Flat 5%</option>
                <option value="FLAT_18">Flat 18%</option>
              </select>
            </Field>
            <div className="grid grid-cols-2 gap-3">
              {text('hsn_code', 'HSN code')}
              <Field label="Weight (g)"><input className="input" type="number" min={1} value={d.weight_grams} onChange={(e) => set('weight_grams', Number(e.target.value))} /></Field>
            </div>
            <Field label="Dispatch type">
              <select className="input" value={d.dispatch_type} onChange={(e) => set('dispatch_type', e.target.value as Draft['dispatch_type'])}>
                <option value="READY_TO_SHIP">Ready to ship</option>
                <option value="MADE_TO_ORDER">Made to order</option>
              </select>
            </Field>
            <Field label="Dispatch in (days)"><input className="input" type="number" min={0} value={d.dispatch_days} onChange={(e) => set('dispatch_days', Number(e.target.value))} /></Field>
          </section>
          <section className="card space-y-2 p-5 text-sm">
            {([
              ['is_active', 'Live on the storefront'],
              ['is_featured', 'Featured in the lookbook'],
              ['is_new_arrival', 'Show in New Arrivals'],
              ['supports_custom_fit', 'Offer custom fit'],
            ] as [keyof Draft, string][]).map(([k, label]) => (
              <label key={k} className="flex items-center gap-2"><input type="checkbox" className="accent-maroon-700" checked={Boolean(d[k])} onChange={(e) => set(k, e.target.checked as never)} /> {label}</label>
            ))}
          </section>
          {!isNew && <button type="button" className="btn-ghost w-full text-red-700" onClick={() => confirm('Archive this product? It will be hidden from the storefront.') && archive.mutate()}>Archive product</button>}
        </aside>
      </div>
    </form>
  )
}

function ImageManager({ product }: { product: AdminProduct }) {
  const qc = useQueryClient()
  const refresh = () => qc.invalidateQueries({ queryKey: ['admin', 'product', product.id] })
  const upload = useMutation({
    mutationFn: (file: File) => {
      const fd = new FormData()
      fd.append('file', file)
      fd.append('kind', 'DETAIL')
      return request(`/api/admin/products/${product.id}/images`, { method: 'POST', body: fd })
    },
    onSuccess: refresh,
  })
  const remove = useMutation({ mutationFn: (imageId: string) => api.del(`/api/admin/images/${imageId}`), onSuccess: refresh })
  const makePrimary = useMutation({
    mutationFn: async (imageId: string) => {
      const ordered = [imageId, ...product.images.map((i) => i.id).filter((x) => x !== imageId)]
      for (const [i, imgId] of ordered.entries()) await api.patch(`/api/admin/images/${imgId}`, { sort_order: i })
    },
    onSuccess: refresh,
  })
  return (
    <section className="card space-y-3 p-5">
      <div className="flex items-center justify-between">
        <p className="font-medium">Images</p>
        <label className="btn-outline cursor-pointer text-xs">
          <Upload size={14} /> Upload close-up
          <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => e.target.files?.[0] && upload.mutate(e.target.files[0])} />
        </label>
      </div>
      <p className="text-xs text-muted">Lookbook images come from the AI Catalog Studio after your approval. Upload raw fabric close-ups here.</p>
      <div className="grid grid-cols-3 gap-3 sm:grid-cols-5">
        {product.images.map((img, i) => (
          <div key={img.id} className="group relative overflow-hidden rounded-lg bg-sand">
            <img src={img.url} alt={img.alt} className="aspect-[3/4] w-full object-cover" />
            <div className="absolute top-1 left-1 flex flex-col gap-1">
              {i === 0 && <Badge tone="maroon">Primary</Badge>}
              {img.is_ai_generated && <Badge tone="gold">AI</Badge>}
              <Badge>{img.kind.toLowerCase()}</Badge>
            </div>
            <div className="absolute inset-x-0 bottom-0 flex justify-between bg-ink/60 p-1 opacity-0 transition group-hover:opacity-100">
              {i > 0 ? <button type="button" className="text-white" onClick={() => makePrimary.mutate(img.id)} title="Make primary"><ArrowUp size={14} /></button> : <span />}
              <button type="button" className="text-white" onClick={() => confirm('Remove this image?') && remove.mutate(img.id)} title="Remove"><Trash2 size={14} /></button>
            </div>
          </div>
        ))}
      </div>
      <ErrorNote error={upload.error ?? remove.error} />
    </section>
  )
}
