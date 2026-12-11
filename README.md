# Radheshyam Boutique

Direct-to-consumer web store for Indian women's ethnicwear: sarees, lehengas, kurtis, anarkalis and suit sets, with made-to-measure tailoring, live video styling and an AI Catalog Studio for product photography.

| Part | Stack |
| --- | --- |
| API | FastAPI, async SQLAlchemy, Alembic, PostgreSQL (SQLite for local dev), Redis (in-memory fallback) |
| Web | React 19, TypeScript, Vite, Tailwind CSS v4, TanStack Query, React Router |
| Integrations | Razorpay, Shiprocket, WhatsApp Business Cloud API, Anthropic Claude (vision) |

Every integration has a **sandbox mode** that is used automatically while its keys are empty. You can run and click through the whole app with no accounts at all. A banner at the top of the storefront lists which integrations are still in sandbox mode.

---

## 1. Run it locally (no Docker)

Requirements: Python 3.12+ and Node 22+.

```bash
cd backend
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt -r requirements-dev.txt
.venv/bin/python -m app.seed            # creates boutique.db, runs migrations, adds sample data
.venv/bin/uvicorn app.main:app --reload --port 8000
```

```bash
cd frontend
npm install
npm run dev                             # http://localhost:5173, proxies /api and /media to :8000
```

If port 8000 is taken, start the API on another port and point Vite at it:
`VITE_API_PROXY=http://127.0.0.1:8010 npm run dev`.

Sample logins (change these before any shared deployment, see `SEED_*` in `.env.example`):

| Role | Login | Where |
| --- | --- | --- |
| Admin | `admin@boutique.local` / `ChangeMe!2026` | `/admin` |
| Master tailor | `tailor@boutique.local` / `ChangeMe!2026` | `/workshop` |
| Demo customer | `customer@boutique.local` / `Customer!2026` or OTP on `9876543210` | `/account` |

In development the OTP is shown on screen, because no SMS or WhatsApp provider is connected.

Run the backend tests:

```bash
cd backend && .venv/bin/pytest
```

Reset the local database (development only): `.venv/bin/python -m app.seed --reset`.

## 2. Run it with Docker Compose

```bash
cp .env.example .env        # fill in what you have; empty keys stay in sandbox mode
docker compose up --build
```

- Storefront: http://localhost:8080 (nginx serves the React build and proxies `/api` and `/media`)
- API: http://localhost:8000/api/health
- Postgres and Redis run as containers. Uploaded media lives in the `media` volume.

---

## 3. What is where

| Feature | Backend | Frontend |
| --- | --- | --- |
| Catalog, filters (category, fabric, craft, occasion, colour, price, dispatch) | `routers/catalog.py` | `pages/Catalog.tsx` |
| Product page: zoom, wash care, alteration margin, PIN check, WhatsApp stylist | `routers/catalog.py` | `pages/ProductPage.tsx` |
| Fall & Pico, blouse (unstitched / standard size / custom fit), 8-point measurements, saved profiles | `services/pricing.py`, `routers/measurements.py` | `components/CustomizeDrawer.tsx`, `MeasurementForm.tsx` |
| One-of-one pieces held for 10 minutes in the bag | `services/inventory.py` | `components/CartDrawer.tsx` |
| GST: CGST+SGST in-state, IGST inter-state, 5% / 18% apparel slab | `services/pricing.py` | `components/Totals.tsx` |
| Razorpay and OTP-verified COD with risky PIN and cart-value limits | `routers/checkout.py`, `services/payments.py` | `pages/Checkout.tsx` |
| Order tracker: placed, fabric allocated, stitching, QC, dispatched, delivered | `services/orders.py` | `pages/OrderPage.tsx` |
| GST invoice PDF and tailor job sheet PDF (no contact or payment details) | `services/pdf.py` | admin order page, `/workshop` |
| Video shopping in 15-minute slots | `routers/consultations.py` | `pages/VideoShopping.tsx`, admin Consultations |
| AI Catalog Studio | `routers/studio.py`, `services/ai_studio.py`, `services/image_generation.py` | `pages/admin/Studio.tsx` |
| Admin: dashboard, orders, catalog CRUD, COD rules, WhatsApp log | `routers/admin.py` | `pages/admin/*` |

### GST rules used

- Prices on the site **include GST**. All money is stored in paise.
- Apparel up to ₹2,500 per piece before tax is taxed at 5%; above that it is 18% (GST rate change effective 22 September 2025). Products can instead be set to a flat 5% or flat 18% rule, and seeded sarees use flat 5%. **Confirm the rule for each product category with your CA.**
- Add-ons (fall & pico, stitching) follow the garment's rate, because they are one composite supply.
- Shipping and COD fees are taxed at 18%.
- When the delivery state equals `BUSINESS_STATE`, tax is split into CGST and SGST. Otherwise it is charged as IGST.

### AI Catalog Studio

1. An admin uploads a raw garment photo. Claude (`ANTHROPIC_MODEL`, default `claude-opus-5-5`) records the fabric, weave, zari, embroidery, border, exact colours and a "must stay identical" list.
2. The admin picks a preset (Editorial South Asian Model, Festive Courtyard or Clean White Studio). The image provider renders candidates from a prompt that pins those details.
3. Claude compares each candidate with the original and scores colour, pattern and embroidery fidelity.
4. **Quality gate:** an admin reviews the original and the candidate side by side, ticks the confirmation and publishes to a SKU. Nothing goes live without that approval.

Without `ANTHROPIC_API_KEY` the analysis falls back to a local pixel-colour reading. `IMAGE_GENERATION_PROVIDER=mock` draws simple preset backdrops. To get real photographic renders, add a provider class in `services/image_generation.py` (implement `ImageGenerationProvider.generate`) and register it in `PROVIDERS`. Which image model to use is still an open decision.

---

## 4. Going live: accounts and keys you need

| Service | What to set | Notes |
| --- | --- | --- |
| Razorpay | `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` | Start with test-mode keys. Webhook: `https://<api-domain>/api/webhooks/razorpay` with events `payment.captured` and `order.paid`. |
| Shiprocket | `SHIPROCKET_EMAIL`, `SHIPROCKET_PASSWORD`, `SHIPROCKET_PICKUP_LOCATION`, `SHIPROCKET_WEBHOOK_TOKEN` | Use a dedicated API user. Webhook: `https://<api-domain>/api/webhooks/shiprocket` with header `x-api-key: <SHIPROCKET_WEBHOOK_TOKEN>`. |
| WhatsApp Cloud API | `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID` | Use a permanent system-user token. Templates are listed below. |
| Anthropic | `ANTHROPIC_API_KEY` | Used for garment analysis and fidelity checks. |
| Business | `BUSINESS_LEGAL_NAME`, `BUSINESS_GSTIN`, `BUSINESS_STATE`, `BUSINESS_ADDRESS`, `PICKUP_PINCODE`, `WHATSAPP_STYLIST_NUMBER` | Printed on invoices and used for the GST split. The current values are placeholders. |

### WhatsApp templates to create in Meta Business Manager

| Template | Category | Body parameters, in order |
| --- | --- | --- |
| `order_placed` | Utility | first name, order number, amount |
| `order_status_update` | Utility | first name, order number, new stage, note |
| `order_dispatched` | Utility | first name, order number, courier, tracking link |
| `consultation_booked` | Utility | first name, date, time (IST), language |
| `otp_code` | Authentication | code (copy-code button) |

Set `WHATSAPP_TEMPLATE_LANGUAGE` to the language code the templates were approved in. Every send, including the mocked ones, appears in Admin → WhatsApp log.

---

## 5. Deploying

The API image runs migrations on start and, when `SEED_ON_START=true`, adds the sample catalog. **Set `SEED_ON_START=false` once real products are live.** With `ENVIRONMENT=production` the API refuses to start on the default `SECRET_KEY`, never exposes OTPs, and blocks `seed --reset`.

### Option A: Google Cloud Run

1. Create Cloud SQL for PostgreSQL 17 and Memorystore for Redis on the same VPC. Create a Cloud Storage bucket for media.
2. Build and push both images to Artifact Registry:
   ```bash
   gcloud builds submit backend  --tag REGION-docker.pkg.dev/PROJECT/boutique/api
   gcloud builds submit frontend --tag REGION-docker.pkg.dev/PROJECT/boutique/web
   ```
3. Deploy the API with:
   - a Cloud SQL connection
   - a VPC connector for Redis
   - a Cloud Storage volume mounted at `/app/media` (Cloud Run volume mounts), with `MEDIA_DIR=/app/media`
   - secrets from Secret Manager
   - environment: `DATABASE_URL=postgresql+asyncpg://USER:PASS@/DB?host=/cloudsql/PROJECT:REGION:INSTANCE`, `REDIS_URL=redis://MEMORYSTORE_IP:6379/0`, `ENVIRONMENT=production`, `PUBLIC_BASE_URL`, `FRONTEND_BASE_URL`, `CORS_ORIGINS`
   - `--min-instances=1`, so the unpaid-order expiry loop keeps running
4. The web image's nginx proxies to `http://api:8000`. On Cloud Run, change `proxy_pass` in `frontend/nginx.conf` to the API service URL. Alternatively, put both services behind one HTTPS load balancer with `/api/*` and `/media/*` routed to the API.
5. Map your domain, then register the Razorpay and Shiprocket webhooks above.

### Option B: AWS

- **Data:** RDS PostgreSQL 17 and ElastiCache Redis.
- **Compute:** ECS Fargate services for `api` and `web` behind an ALB. Route `/api/*` and `/media/*` to the API target group and everything else to web.
- **Media:** an EFS volume mounted at `/app/media`.
- **Images:** push to ECR. Keep secrets in Secrets Manager and inject them as task environment variables.
- **Health check:** `/api/health`.

### Things to know before production

- The app was developed against SQLite locally. The Postgres path (asyncpg, Alembic migration `0001`) still needs a run under Docker Compose before launch.
- Media is stored on disk. A `MediaStorage` interface exists in `services/storage.py` if you later want direct S3 or GCS uploads.
- Draft the policy pages (`/policies/returns`, `shipping`, `privacy`, `terms`) with your own legal text.

---

## 6. End-to-end launch checklist

Run this on staging with Razorpay **test** keys before switching to live keys.

**Storefront**
- [ ] Home, category pages and filters load. Search finds a product by name and by SKU.
- [ ] Product page: zoom works, the PIN check reports serviceable and non-serviceable PINs, and the WhatsApp stylist link opens with the product name filled in.
- [ ] Saree with fall & pico and a custom-fit blouse: the measurement form rejects out-of-range values, and the price updates with the add-on fees.
- [ ] Signed in: save a measurement profile and reuse it on another product.
- [ ] One-of-one piece: add it to the bag in two browsers. The second gets "held in another bag", and the hold releases after 10 minutes.

**Checkout and payments**
- [ ] Prepaid order through Razorpay test mode. The order becomes paid through both the checkout callback and the `payment.captured` webhook.
- [ ] Abandon a Razorpay payment. The unpaid order expires and its stock returns.
- [ ] COD: the OTP arrives on WhatsApp and the order is placed. COD is hidden for a risky PIN and for a cart above the COD limit.
- [ ] Telangana address shows CGST + SGST, and an out-of-state address shows IGST. The invoice PDF matches the totals and shows the GSTIN.

**Operations**
- [ ] Admin advances an order through every stage. The customer tracker updates and a WhatsApp message is sent at each stage.
- [ ] "Create shipment" returns a Shiprocket AWB, and the Shiprocket webhook moves the order to delivered.
- [ ] Tailor login sees the job and prints the job sheet. The sheet shows no phone, address or price.
- [ ] Cancel an order. Its stock is restored.
- [ ] Book a video consultation. The same slot cannot be booked twice, the admin adds a meet link, and the customer gets a WhatsApp message.
- [ ] AI Studio: upload a photo, review the Claude analysis, generate in all three presets, reject one, approve one to a SKU, and confirm it shows as the primary image on the storefront.

**Security and settings**
- [ ] `ENVIRONMENT=production`, a strong `SECRET_KEY`, seeded staff passwords changed, and `SEED_ON_START=false`.
- [ ] `CORS_ORIGINS` lists only your domain, and HTTPS is used everywhere.
- [ ] Database backups are on. Admin → COD rules has the right fees and limits.
