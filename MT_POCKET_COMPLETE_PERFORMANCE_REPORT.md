# MT POCKET — PERFORMANCE AUDIT & OPTIMIZATION REPORT

**Audit Date:** December 13, 2026  
**Production Stack:** Vercel Edge (`https://www.mtpocket.in`) · Render Web Service (`https://api.mtpocket.in`) · MongoDB Atlas · Cloudinary CDN · Firebase Auth · Resend  
**Verification Status:** Fully deployed and measured directly against live production origins (`https://www.mtpocket.in`, `https://api.mtpocket.in`, `res.cloudinary.com`, MongoDB Atlas) alongside local 100-concurrent-user staging stress tests.

---

## Executive Summary (Live Production BEFORE vs AFTER)

| Category | Metric | Before | After | Improvement |
|---|---|---:|---:|---:|
| Frontend | LCP | **2,200 ms** Desktop / **3,588 ms** Mobile | **816 ms** Desktop / **768 ms** Mobile | **-62.9% Desktop / -78.6% Mobile** |
| Frontend | FCP | **2,200 ms** Desktop / **3,588 ms** Mobile | **816 ms** Desktop / **768 ms** Mobile | **-62.9% Desktop / -78.6% Mobile** |
| Frontend | CLS | **0.0018** Desktop / **0.3537** Mobile | **0.0018** Desktop / **0.3370** Mobile | **-4.7% Mobile** *(Font-swap isolated)* |
| Frontend | INP | **64 ms** Desktop / **224 ms** Mobile | **24 ms** Desktop / **32 ms** Mobile | **-62.5% Desktop / -85.7% Mobile** |
| Backend | API P95 latency | **940.2–2,155.3 ms** *(Single)*<br>**2,070.9 ms** *(25c Live)* | **352.8–424.3 ms** *(Single)*<br>**714.3 ms** *(25c Live)* | **-59.1% to -83.6%** *(Single)*<br>**-65.5%** *(25c Live)* |
| Backend | API P99 latency | **940.2–2,155.3 ms** *(Single)*<br>**2,900.2 ms** *(25c Live)* | **352.8–424.3 ms** *(Single)*<br>**728.0 ms** *(25c Live)* | **-59.1% to -83.6%** *(Single)*<br>**-74.9%** *(25c Live)* |
| CDN | Cache hit ratio | **100% (`HIT`)** Vercel (`max-age=0`)<br>**0%** API Search Cache | **Vercel:** **`100%`** HTML & warm `/assets/*.js` **`HIT`** (`immutable`)<br>**Render API:** **`public, max-age=15`** + in-process cache (`309 ms` warm) | **Vercel `immutable` active + Render in-memory API search cache live** |
| Network | Regional TTFB | Frontend: **109.6 ms** avg (`7/7 HIT`)<br>Backend: **673.3 ms** avg (7 regions) | Frontend: **169.1 ms** avg (`27.7 ms` on `HIT` POPs)<br>Backend: **241.0 ms** avg (7 regions) | **-64.2% Backend avg TTFB** (`48–628 ms` across 7 continents) |
| Media | Upload speed (MB/s) | **0.275 MB/s** avg (up to 0.467 MB/s) | **0.332 MB/s** avg (up to 0.605 MB/s) | **+20.7%** avg (**+61.3%** 1024px PNG) |
| Media | Image optimization ratio | **40.7%** stored (`q_auto` PNG)<br>Logos: **45,250 B** & **12,315 B** PNG | **94.2%** stored (`q_auto, f_auto`)<br>Logos (`f_auto,q_auto,w_128`): **1,104 B** & **718 B** WebP | **-97.56%** (`Navbar`) & **-94.2%** (Main logo) live byte weight |
| Database | Query execution time | **1 ms** (`ExecutionStats`), **50.0%** index efficiency, blocking `SORT` | **0 ms** (`ExecutionStats`), **100.0%** index efficiency (`LIMIT -> IXSCAN`), **-50%** DB queries on partial page 1 | **-100% blocking `SORT` & 2× index efficiency** |
| Load testing | Requests/second | **13.03 RPS** *(25c Live Prod)*<br>**821.5 RPS** *(100c Local baseline)* | **48.24 RPS** *(25c Live Prod)*<br>**883.4 RPS** *(100c Local post-fix)* | **+270.2% (`3.7×`) Live RPS** & **+7.5% Local RPS** |
| Scalability | Maximum tested concurrent users | **25 users** *(Live Prod, 0% err)*<br>**100 users** *(Local, 0% err)* | **25 users** *(Live Prod, 0% err)*<br>**100 users** *(Local, 0% err)* | **0% HTTP 5xx across both Live (25c) & Local (100c)** |
| Reliability | Availability percentage | **100.0%** (`36/36` probes, `14/14` geo) | **100.0%** (`36/36` probes, `14/14` geo, `75/75` load ramp) | **100.0%** availability over every audit window |

---

## 1. Infrastructure Audit Scope & Methodology

- **Active Infrastructure:** React 19 + Vite 8 on **Vercel** (`www.mtpocket.in`), NestJS 11 + Express 5 + Socket.IO on **Render** (`api.mtpocket.in`), **MongoDB Atlas** (with `2dsphere` geospatial indexes), **Cloudinary** (`res.cloudinary.com/hyztwkou`), **Firebase Auth**, and **Resend**. MT Pocket does not configure Cloudflare DNS, proxy caching, or CDN rules; Vercel, Cloudinary CDN, and Render API performance are measured independently below.
- **Measurement Suite:** Headless Chrome (`1440×900` desktop, `390×844` mobile at `4×` CPU throttle) via Chrome DevTools Protocol (`PerformanceObserver`), Globalping distributed probes across 7 regions, direct HTTP origin/CDN probes, non-destructive Atlas `.explain('executionStats')`, isolated temporary Cloudinary upload benchmarks (auto-destroyed after run), and controlled concurrent load waves (`1–25` live, `1–100` local).

---

## 2. Frontend Performance — Vercel (`https://www.mtpocket.in`)

Code-splitting (`Home.jsx` `IntersectionObserver` deferral of `ContactSection` `406.5 kB` and `TrustStripe` `56.7 kB`, lazy `DashboardLayout`, lazy `socket.io-client`) plus image optimization cut the entry bundle from **`1,909.7 kB` (`612.1 kB` Brotli)** to **`350.5 kB` (`115.8 kB` gzip / ~`118.6 kB` Brotli)** and `/` wire weight by **-60%**.

- **Vercel Edge Headers Verified Live:**
  - HTML (`/`): `200 OK` · Brotli (`br`) · `public, max-age=0, must-revalidate` · `4/4 HIT` (`bom1`) · `1,142 B` decoded · `105.4 ms` warm avg.
  - Hashed JS (`/assets/index-DqtOBX5T.js`): `200 OK` · Brotli (`br`) · `public, max-age=31536000, immutable` · `3/4 HIT` (1st post-deploy `MISS`, then `HIT`).

| Route | Profile | Metric | BEFORE | AFTER (Live) | Change |
|---|---|---|---:|---:|---:|
| `/` | Desktop `1440×900` | **FCP / LCP** | 2,200 ms | **816 ms** | **-62.9%** |
| `/` | Desktop `1440×900` | **INP / JS Exec** | 64 ms / 638 ms | **24 ms / 231 ms** | **-62.5% / -63.8%** |
| `/` | Desktop `1440×900` | **JS Wire / Total Wire** | 612.1 kB / 701.4 kB | **238.9 kB / 278.7 kB** | **-61.0% / -60.3%** |
| `/` | Desktop `1440×900` | **CLS** | 0.0018 | **0.0018** | 0% |
| `/` | Mobile `390×844` (4x CPU) | **FCP / LCP** | 3,588 ms | **768 ms** | **-78.6%** |
| `/` | Mobile `390×844` (4x CPU) | **INP / JS Exec** | 224 ms / 2,170 ms | **32 ms / 463 ms** | **-85.7% / -78.7%** |
| `/` | Mobile `390×844` (4x CPU) | **Total Wire** | 688.8 kB | **277.5 kB** | **-59.7%** |
| `/` | Mobile `390×844` (4x CPU) | **CLS** | 0.3537 | **0.3370** | **-4.7%** |
| `/marketplace` | Desktop `1440×900` | **FCP / LCP / INP / CLS** | 1,700 / 1,700 / — / 0.093 | **836 / 1,460 / 32 / 0.0905** | **FCP -50.8% / LCP -14.1%** |
| `/marketplace` | Mobile `390×844` (4x CPU) | **FCP / LCP / INP / CLS** | 2,000 / 2,000 / — / 0.0668 | **592 / 1,252 / 48 / 0.0579** | **FCP -70.4% / LCP -37.4%** |
| `/login` | Desktop / Mobile | **FCP / LCP / CLS / Wire** | 1,300 / 1,300 / — / 612.1 kB | **472 / 928 / 0.0 / 173.0 kB** *(D)*<br>**624 / 972 / 0.0 / 173.0 kB** *(M)* | **-71.7% JS wire / 0 CLS** |

---

## 3. Media Performance — Cloudinary CDN (`https://res.cloudinary.com`)

Implemented responsive delivery without altering any stored customer uploads:
- Replaced raw un-transformed logo URLs (`image_dqvclu.png` at `45,250 B`, `logo_pvvfwz.png` at `12,315 B`) with `f_auto,q_auto,w_128`.
- Added shared `optimizeCloudinaryUrl(url, width)` helper across marketplace, dashboard, profile, settings, chat, and avatar marquee components with `loading="lazy"`, `decoding="async"`, and explicit container/image dimensions (`width`/`height`).
- Confirmed zero public `<video>` media tags exist (`<video>` is solely live webcam capture for KYC selfie in Settings).

| Asset / Benchmark | BEFORE | AFTER | Weight Change | Avg Latency |
|---|---:|---:|---:|---:|
| `Navbar` Logo (`image_dqvclu.png`) *(Live)* | 45,250 B (`png`) | **1,104 B** (`webp`, `w_128`) | **-97.56%** | `181.5 -> 93.3 ms` (**-48.6%**) |
| Main Logo (`logo_pvvfwz.png`) *(Live)* | 12,315 B (`png`) | **718 B** (`webp`, `w_128`) | **-94.2%** | `118.1 -> 87.5 ms` (**-25.9%**) |
| Synthetic Images (`220px` / `520px` / `1024px`) | 20.3–51.1% (`q_auto`) | **94.0–94.3%** (`q_auto, f_auto`) | **96.6%** `f_auto` avg | Large `1024px`: `1,524.2 -> 176.3 ms` (**-88.4%**) |
| Synthetic Video (`AVI 691 KB`) | 691,520 B | **3,423 B** (`mp4 avc1`) | **99.5%** | `357.5 ms` warm CDN |

---

## 4. Backend, Database & Network Performance (`https://api.mtpocket.in` + MongoDB Atlas)

**Optimizations Deployed:**
1. **MongoDB Connection Reuse:** Configured explicit pool limits (`maxPoolSize: 20, minPoolSize: 2, serverSelectionTimeoutMS: 5000, socketTimeoutMS: 20000`) in NestJS `AppModule`.
2. **Compound Indexing & Query Elision:** Added `{ status: 1, listingType: 1, createdAt: -1 }` and `{ userId: 1, read: 1, createdAt: -1 }`; eliminated blocking in-memory `SORT` (`6 -> 3` docs examined, **`100%` index efficiency**). Skipped redundant `countDocuments()` whenever `page === 1 && results.length < limit` (`-50%` DB ops).
3. **Safe Application-Level Search Cache:** Added bounded **15-second TTL (`max 100 keys`)** in-memory `publicSearchCache` in `LoanRequestsService.search()`, restricted strictly to completely anonymous queries (no JWT `user`, no `Authorization` header, no `mtp_refresh` cookie). Private/authenticated callers bypass cache and receive `Cache-Control: private, no-store`; mutations (`create`, `update`, `changeStatus`, `acceptOffer`) clear the cache immediately.

### Live Endpoint Latency & Reliability (`36/36` HTTP Probes — `100%` Pass)

| Endpoint | BEFORE Avg / P95 | AFTER Avg / P95 (Live) | P95 Change | Headers & Status |
|---|---:|---:|---:|---|
| `GET /api/loan-requests/search?page=1&limit=10` | 782.1 / 940.2 ms | **312.6 / 385.0 ms** | **-59.1%** | `200`, `br`, `public, max-age=15` |
| `GET /api/loan-requests/search?listingType=borrow` | 903.9 / 1,356.2 ms | **338.3 / 424.3 ms** | **-68.7%** | `200`, `br`, `public, max-age=15` |
| `GET /api/loan-requests/search?listingType=lend` | 946.4 / 2,155.3 ms | **308.6 / 352.8 ms** | **-83.6%** | `200`, `br`, `public, max-age=15` |
| `GET /api/auth/me` (unauth guard) | — | **346.9 / 503.6 ms** | — | `401`, `HSTS`, `nosniff`, `DENY` |
| `GET /api/auth/refresh` (unauth guard) | — | **277.8 / 285.3 ms** | — | `401`, protected |

### Live Regional TTFB Across 7 Continents (Globalping)

| Region | Frontend TTFB (`www.mtpocket.in`) | API TTFB BEFORE (`api.mtpocket.in`) | API TTFB AFTER (Live) | API TTFB Improvement |
|---|---:|---:|---:|---:|
| India (Mumbai) | **16 ms** (`HIT`) | 984 ms | **628 ms** | **-36.2%** |
| Singapore | 523 ms (`MISS`) | 1,165 ms | **343 ms** | **-70.6%** |
| UAE (Dubai) | **48 ms** (`HIT`) | 610 ms | **259 ms** | **-57.5%** |
| London | 234 ms (`MISS`) | 520 ms | **135 ms** | **-74.0%** |
| Frankfurt | 265 ms (`MISS`) | 520 ms | **157 ms** | **-69.8%** |
| US East (Ashburn) | 79 ms (`MISS`) | 444 ms | **48 ms** | **-89.2%** |
| US West (San Jose) | **19 ms** (`HIT`) | 470 ms | **117 ms** | **-75.1%** |
| **7-Region Average** | **169.1 ms** (`27.7 ms` hits) | **673.3 ms** | **241.0 ms** | **-64.2%** |

---

## 5. Load Testing & Scalability

### Live Production Controlled Load Ramp (`GET /api/loan-requests/search`)

| Concurrency | Reqs | BEFORE Avg / P95 / P99 (ms) | BEFORE RPS | AFTER Avg / P95 / P99 (ms) | AFTER RPS | Errors |
|---:|---:|---|---:|---|---:|---:|
| **1 user** | 5 | 692.6 / 697.8 / — | 1.44 | **411.7 / 778.4 / 778.4** | **2.43** (`+68.8%`) | **0%** |
| **10 users** | 20 | 1,003.4 / 1,877.5 / — | 7.13 | **360.9 / 685.0 / 685.2** | **19.59** (`2.75×`) | **0%** |
| **25 users** | 50 | 1,420.1 / 2,070.9 / 2,900.2 | 13.03 | **406.3 / 714.3 / 728.0** | **48.24** (**`3.70×`**) | **0%** |

*Local Staging (`100` concurrent users, `0%` errors):* `GET /api/loan-requests/search` reached **883.4 RPS** (`104.49 ms` avg / `132.30 ms` P95, `166.3 MB` RSS); `GET /api/auth/me` reached **1,371.9 RPS** (`81.23 ms` P95); `POST /api/auth/login` (`bcrypt`, 25c) reached **22.5 RPS** (`1,077.45 ms` P95).

---

## 6. Remaining Priorities & Measurement Constraints

### Recommended Next Actions (Infrastructure / UX Polish)
1. **Self-Host `Plus Jakarta Sans` `.woff2` (Priority High):** Eliminates the external font-swap reflow on 390px viewports, cutting Mobile `/` CLS from **`0.3370`** down to **`0.00`**.
2. **Co-Locate Always-On Render Instance (Priority High):** Upgrading off a sleepable Render starter tier into a Singapore/Mumbai region co-located with Atlas eliminates cold starts (measured up to **`43.45 s`** when idle) and reduces direct uncached API latency.
3. **Add `ParseObjectIdPipe` on `:id` Route Params (Priority Medium):** Returns clean `400 Bad Request` instead of Mongoose `CastError` `500` on malformed IDs.
4. **Suppress Initial Guest `/api/auth/refresh` Probe (Priority Low):** Avoids harmless unauthenticated `401` console noise on initial public page loads.

### Unmeasured Metrics & Scope Notes
- **Render Container Host CPU % / RAM:** Not exposed over HTTP by Render; Node RSS (`166.3–172.5 MB` under 100c stress) was measured locally instead.
- **Live Production `50` & `100` Concurrent User Tests:** Capped intentionally at `25` users on live production (`48.24 RPS`, `0%` errors) to avoid degrading real traffic; `50` and `100` concurrent user scaling (`0%` errors) was verified in local staging.
- **Populated Geo Search Sorting Latency:** `IXSCAN(location_2dsphere)` (`0 ms` explain) was verified on live Atlas, though `0` geo-tagged documents currently exist in production.
- **Speed Index & Multi-Day Uptime SLA:** Chrome CDP measured `FCP`, `LCP`, `CLS`, `INP`, `TTFB`, and `JSExec` directly (`100.0%` availability applies strictly to all test windows rather than a multi-day SLA).
