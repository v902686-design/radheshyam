import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, ImagePlus, ShieldCheck, Sparkles, Wand2, X } from 'lucide-react'
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Badge, ErrorNote, Field, Notice, Spinner } from '../../components/ui'
import { api, request } from '../../lib/api'
import { formatDate } from '../../lib/format'
import type { AdminProduct, StudioCandidate, StudioJob } from '../../lib/types'
import { AdminTitle } from './AdminLayout'

interface PresetInfo {
  presets: { value: string; label: string }[]
  analysis_engine: string
  model: string | null
  image_provider: string
}

function Score({ label, value }: { label: string; value: number }) {
  const tone = value >= 85 ? 'bg-emerald-600' : value >= 65 ? 'bg-gold-500' : 'bg-red-600'
  return (
    <div>
      <div className="flex justify-between text-[11px]"><span className="text-muted">{label}</span><span className="font-semibold">{value}</span></div>
      <div className="mt-0.5 h-1.5 rounded-full bg-ink/10"><div className={`h-1.5 rounded-full ${tone}`} style={{ width: `${value}%` }} /></div>
    </div>
  )
}

/** Drag the handle to compare the original photo with the studio render. */
function CompareSlider({ original, candidate }: { original: string; candidate: string }) {
  const [pos, setPos] = useState(50)
  return (
    <div className="relative aspect-[3/4] overflow-hidden rounded-xl bg-sand select-none">
      <img src={candidate} alt="Studio candidate" className="absolute inset-0 h-full w-full object-contain" />
      <div className="absolute inset-0 overflow-hidden" style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }}>
        <img src={original} alt="Original" className="h-full w-full object-contain" />
      </div>
      <div className="absolute inset-y-0 w-0.5 bg-white shadow" style={{ left: `${pos}%` }} />
      <span className="absolute top-2 left-2 rounded bg-ink/70 px-1.5 py-0.5 text-[10px] text-white">Original</span>
      <span className="absolute top-2 right-2 rounded bg-maroon-700/90 px-1.5 py-0.5 text-[10px] text-white">Studio</span>
      <input type="range" min={0} max={100} value={pos} onChange={(e) => setPos(Number(e.target.value))} className="absolute inset-x-3 bottom-3 accent-maroon-700" aria-label="Compare original and studio image" />
    </div>
  )
}

function CandidateCard({ c, job, products, defaultProduct }: { c: StudioCandidate; job: StudioJob; products: AdminProduct[]; defaultProduct: string }) {
  const qc = useQueryClient()
  const [productId, setProductId] = useState(defaultProduct)
  const [checked, setChecked] = useState(false)
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['studio', 'job', job.id] })
    qc.invalidateQueries({ queryKey: ['studio', 'jobs'] })
  }
  const approve = useMutation({ mutationFn: () => api.post(`/api/admin/studio/candidates/${c.id}/approve`, { product_id: productId, make_primary: true }), onSuccess: refresh })
  const reject = useMutation({ mutationFn: () => api.post(`/api/admin/studio/candidates/${c.id}/reject`), onSuccess: refresh })
  const f = c.fidelity
  const recTone = f.recommendation === 'APPROVE' ? 'green' : f.recommendation === 'REJECT' ? 'red' : 'gold'
  return (
    <div className={`card overflow-hidden ${c.status === 'REJECTED' ? 'opacity-50' : ''}`}>
      <div className="grid gap-3 p-3 sm:grid-cols-2">
        <div className="space-y-1">
          <p className="text-[11px] text-muted">Original</p>
          <img src={job.raw_image_url} alt="Original" className="aspect-[3/4] w-full rounded-lg bg-sand object-contain" />
        </div>
        <div className="space-y-1">
          <p className="text-[11px] text-muted">Studio · {c.preset.replace(/_/g, ' ').toLowerCase()}</p>
          <img src={c.image_url} alt="Candidate" className="aspect-[3/4] w-full rounded-lg bg-sand object-contain" />
        </div>
      </div>
      <details className="px-3">
        <summary className="cursor-pointer text-xs text-maroon-700">Overlay compare</summary>
        <div className="mx-auto max-w-xs py-2"><CompareSlider original={job.raw_image_url} candidate={c.image_url} /></div>
      </details>
      <div className="space-y-3 border-t border-ink/10 p-4">
        <div className="flex items-center justify-between">
          <span className="text-sm font-medium">Fidelity check</span>
          <Badge tone={recTone}>{f.source === 'claude' ? 'Claude' : 'Local'}: {f.recommendation.toLowerCase()}</Badge>
        </div>
        <div className="grid grid-cols-2 gap-x-4 gap-y-2">
          <Score label="Colour" value={f.color_fidelity} />
          <Score label="Pattern" value={f.pattern_fidelity} />
          <Score label="Embroidery / zari" value={f.embroidery_fidelity} />
          <Score label="Overall" value={f.overall} />
        </div>
        {f.issues.length > 0 && (
          <ul className="list-disc space-y-0.5 pl-4 text-xs text-muted">{f.issues.map((i) => <li key={i}>{i}</li>)}</ul>
        )}
        {c.status === 'PENDING' ? (
          <div className="space-y-2">
            <Field label="Publish to product">
              <select className="input" value={productId} onChange={(e) => setProductId(e.target.value)}>
                <option value="">Choose SKU…</option>
                {products.map((p) => <option key={p.id} value={p.id}>{p.sku} · {p.name}</option>)}
              </select>
            </Field>
            <label className="flex items-start gap-2 text-xs">
              <input type="checkbox" className="mt-0.5 accent-maroon-700" checked={checked} onChange={(e) => setChecked(e.target.checked)} />
              I've compared this with the original: shade, zari border and motifs match the physical garment.
            </label>
            <div className="flex gap-2">
              <button className="btn-primary flex-1" disabled={!productId || !checked || approve.isPending} onClick={() => approve.mutate()}><Check size={16} /> Approve & publish</button>
              <button className="btn-outline" disabled={reject.isPending} onClick={() => reject.mutate()}><X size={16} /> Reject</button>
            </div>
            <ErrorNote error={approve.error ?? reject.error} />
          </div>
        ) : (
          <Badge tone={c.status === 'APPROVED' ? 'green' : 'red'}>{c.status === 'APPROVED' ? 'Published' : 'Rejected'}</Badge>
        )}
      </div>
    </div>
  )
}

function JobView({ jobId, products, info }: { jobId: string; products: AdminProduct[]; info?: PresetInfo }) {
  const qc = useQueryClient()
  const { data: job } = useQuery({ queryKey: ['studio', 'job', jobId], queryFn: () => api.get<StudioJob>(`/api/admin/studio/jobs/${jobId}`) })
  const [preset, setPreset] = useState('CLEAN_WHITE_STUDIO')
  const [count, setCount] = useState(2)
  const generate = useMutation({
    mutationFn: () => api.post<StudioJob>(`/api/admin/studio/jobs/${jobId}/generate`, { preset, count }),
    onSuccess: (j) => {
      qc.setQueryData(['studio', 'job', jobId], j)
      qc.invalidateQueries({ queryKey: ['studio', 'jobs'] })
    },
  })
  if (!job) return <Spinner />
  const a = job.analysis
  return (
    <div className="space-y-6">
      <div className="grid gap-6 md:grid-cols-[220px_1fr] 2xl:grid-cols-[260px_1fr]">
        <img src={job.raw_image_url} alt="Raw upload" className="aspect-[3/4] w-full rounded-xl bg-sand object-contain" />
        <div className="card space-y-3 p-5">
          <div className="flex items-center justify-between">
            <p className="font-display text-2xl text-maroon-700">{a.suggested_title}</p>
            <Badge tone={job.analysis_source === 'claude' ? 'green' : 'gold'}>{job.analysis_source === 'claude' ? 'Analysed by Claude' : 'Local preview analysis'}</Badge>
          </div>
          {job.warning && <Notice tone="warn">{job.warning}</Notice>}
          <div className="flex flex-wrap gap-2">
            {a.dominant_colors.map((c) => (
              <span key={c.hex + c.name} className="chip"><span className="h-3 w-3 rounded-full border border-ink/10" style={{ background: c.hex }} />{c.name} <span className="text-muted">{c.hex}</span></span>
            ))}
          </div>
          <dl className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
            {([
              ['Category', a.category], ['Fabric', a.fabric_type], ['Weave', a.weave], ['Zari', a.zari_details],
              ['Embroidery', a.embroidery_details], ['Border', a.border_description], ['Neckline', a.neckline], ['Sleeves', a.sleeve_style],
            ] as [string, string][]).map(([k, v]) => (
              <div key={k}><dt className="inline text-muted">{k}: </dt><dd className="inline">{v}</dd></div>
            ))}
          </dl>
          {a.must_preserve.length > 0 && (
            <div className="rounded-lg bg-sand/60 p-3 text-xs">
              <p className="mb-1 flex items-center gap-1 font-semibold"><ShieldCheck size={14} /> Must stay identical</p>
              <ul className="list-disc pl-4">{a.must_preserve.map((m) => <li key={m}>{m}</li>)}</ul>
            </div>
          )}
          <p className="text-xs text-muted">{a.photo_quality_notes}</p>
        </div>
      </div>

      <div className="card flex flex-wrap items-end gap-3 p-4">
        <Field label="Lookbook preset">
          <select className="input" value={preset} onChange={(e) => setPreset(e.target.value)}>
            {(info?.presets ?? []).map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
          </select>
        </Field>
        <Field label="Candidates">
          <select className="input" value={count} onChange={(e) => setCount(Number(e.target.value))}>
            {[1, 2, 3, 4].map((n) => <option key={n}>{n}</option>)}
          </select>
        </Field>
        <button className="btn-primary" disabled={generate.isPending} onClick={() => generate.mutate()}>
          {generate.isPending ? <><Spinner className="text-white" /> Rendering & checking…</> : <><Wand2 size={16} /> Generate</>}
        </button>
        <span className="text-xs text-muted">Renderer: {info?.image_provider}</span>
        <div className="w-full"><ErrorNote error={generate.error} /></div>
      </div>

      {job.candidates.length > 0 && (
        <div className="grid gap-6 2xl:grid-cols-2">
          {[...job.candidates].reverse().map((c) => (
            <CandidateCard key={c.id} c={c} job={job} products={products} defaultProduct={job.product_id ?? ''} />
          ))}
        </div>
      )}
    </div>
  )
}

export default function Studio() {
  const qc = useQueryClient()
  const [params, setParams] = useSearchParams()
  const [productId, setProductId] = useState(params.get('product') ?? '')
  const jobId = params.get('job')
  const info = useQuery({ queryKey: ['studio', 'presets'], queryFn: () => api.get<PresetInfo>('/api/admin/studio/presets') })
  const jobs = useQuery({ queryKey: ['studio', 'jobs'], queryFn: () => api.get<StudioJob[]>('/api/admin/studio/jobs') })
  const products = useQuery({ queryKey: ['admin', 'products', ''], queryFn: () => api.get<AdminProduct[]>('/api/admin/products') })
  const upload = useMutation({
    mutationFn: (file: File) => {
      const fd = new FormData()
      fd.append('file', file)
      if (productId) fd.append('product_id', productId)
      return request<StudioJob>('/api/admin/studio/jobs', { method: 'POST', body: fd })
    },
    onSuccess: (job) => {
      qc.setQueryData(['studio', 'job', job.id], job)
      qc.invalidateQueries({ queryKey: ['studio', 'jobs'] })
      setParams({ job: job.id })
    },
  })

  return (
    <div>
      <AdminTitle title="AI Catalog Studio" sub="Raw garment photo → Claude garment analysis → lookbook preset → side-by-side review → publish">
        {info.data && (
          <Badge tone={info.data.analysis_engine === 'claude' ? 'green' : 'gold'}>
            <Sparkles size={12} className="mr-1" />
            {info.data.analysis_engine === 'claude' ? `Claude vision (${info.data.model})` : 'Local preview mode: add ANTHROPIC_API_KEY for Claude'}
          </Badge>
        )}
      </AdminTitle>
      <Notice>Quality gate: nothing reaches the storefront until you approve it. Compare fabric shade, zari borders and motifs against the original before publishing.</Notice>

      <div className="mt-6 grid gap-6 xl:grid-cols-[280px_1fr]">
        <aside className="space-y-4">
          <div className="card space-y-3 p-4">
            <Field label="Link to product (optional)">
              <select className="input" value={productId} onChange={(e) => setProductId(e.target.value)}>
                <option value="">No product yet</option>
                {(products.data ?? []).map((p) => <option key={p.id} value={p.id}>{p.sku} · {p.name}</option>)}
              </select>
            </Field>
            <label className={`flex cursor-pointer flex-col items-center gap-2 rounded-xl border-2 border-dashed border-maroon-200 p-6 text-center text-sm hover:bg-maroon-50 ${upload.isPending ? 'pointer-events-none opacity-60' : ''}`}>
              {upload.isPending ? <Spinner /> : <ImagePlus className="text-maroon-700" />}
              <span>{upload.isPending ? 'Analysing garment…' : 'Upload raw garment photo'}</span>
              <span className="text-xs text-muted">JPEG, PNG or WebP up to 15 MB</span>
              <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => e.target.files?.[0] && upload.mutate(e.target.files[0])} />
            </label>
            <ErrorNote error={upload.error} />
          </div>
          <div className="card p-2">
            <p className="px-2 py-1 text-xs font-medium text-muted uppercase">Recent jobs</p>
            <ul className="max-h-[480px] overflow-y-auto">
              {(jobs.data ?? []).map((j) => (
                <li key={j.id}>
                  <button onClick={() => setParams({ job: j.id })} className={`flex w-full items-center gap-2 rounded-lg p-2 text-left text-sm ${jobId === j.id ? 'bg-maroon-50' : 'hover:bg-sand/60'}`}>
                    <img src={j.raw_image_url} alt="" className="h-12 w-9 rounded object-cover" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate">{j.analysis.suggested_title}</span>
                      <span className="text-[11px] text-muted">{formatDate(j.created_at, true)} · {j.candidates.length} candidates</span>
                    </span>
                  </button>
                </li>
              ))}
              {jobs.data?.length === 0 && <li className="p-2 text-xs text-muted">No jobs yet.</li>}
            </ul>
          </div>
        </aside>
        <div>{jobId ? <JobView key={jobId} jobId={jobId} products={products.data ?? []} info={info.data} /> : <div className="card p-10 text-center text-muted">Upload a photo or pick a recent job to start.</div>}</div>
      </div>
    </div>
  )
}
