# MT Pocket — Project Overview & Architecture

MT Pocket is a full-stack **peer-to-peer (P2P) lending marketplace and community platform** that connects verified borrowers and lenders directly. **MT Pocket never holds, escrows, or processes money**: instead, it provides identity/contact verification, structured loan request & lender offer listings, real-time negotiation chat, and safety/moderation workflows so peers can connect safely and negotiate terms directly.

---

## 1. Core Application Features

- **Multi-Channel Authentication & Identity Verification:**
  - Account registration and login via **Email + OTP + Password** or **Phone OTP (Firebase) + Password**.
  - Password reset via Email OTP or Firebase Phone OTP.
  - Silent session persistence via HTTP-only `mtp_refresh` refresh cookies (`30d` TTL, rotated on use) paired with short-lived Bearer JWT access tokens (`15m` TTL).
  - Post-login addition & OTP verification of a secondary email or phone number (`Settings`).
  - **KYC Identity Verification:** Users upload a government ID (`aadhaar`, `pan`, `passport`, or `driving_license`) plus a live selfie; files are stored privately in Cloudinary (`type: 'authenticated'`), hashed (`SHA-256`) for duplicate-submission detection, scored for image blur, and reviewed/approved by admins with an immutable audit trail (`DocumentAudit`).
- **Two-Way Lending Marketplace:**
  - Users hold a role of `borrower`, `lender`, or `both` (settable during onboarding or updated later).
  - **Borrow Requests (`listingType: 'borrow'`)** and **Lender Capital Offers (`listingType: 'lend'`)** with category filtering, full-text keyword search (`$text`), MongoDB `2dsphere` geospatial radius filtering (`$geoWithin` / `$centerSphere`), and optional product/collateral photos.
  - Lenders send offers on open borrower requests; borrowers can accept one offer (moving the listing to `in_progress`) or reject offers; lenders can withdraw pending offers.
- **Real-Time Peer Chat (`Socket.IO` + REST):**
  - Thread-per-offer or marketplace inquiry (`isRequest: true` requiring recipient acceptance).
  - Online presence indicators, `lastActiveAt` timestamps, typing events, delivery/read receipts, 15-minute message editing, emoji reactions, delete-for-me, and Cloudinary media attachments.
- **Safety, Moderation & Support:**
  - Two-way blocking (`BlocksModule`) hides blocked users' public profiles and prevents offers/inquiries between blocked pairs.
  - User abuse reporting (`ReportsModule`) with automatic severity classification, 3-report auto-flagging, and append-only action logs.
  - Hybrid Support Ticket center (`SupportModule`) storing tickets in MongoDB and sending confirmation/alert emails via Resend.
  - Role-Based Admin Dashboard (`reviewer` vs `super_admin` permissions matrix in `rbac.guard.ts`) for KYC review, user suspend/unsuspend/ban lifecycle, report resolution, and ticket management.

---

## 2. Technology Stack (Verified Against Codebase)

| Layer | Technology | Where Used |
|---|---|---|
| **Frontend** | React 19 + Vite 8 + React Router 7 + Tailwind CSS v4 + Framer Motion | `frontend/` SPA |
| **Backend API** | NestJS 11 + Express 5 + Passport JWT + Socket.IO (`@nestjs/platform-socket.io`) | `backend/` REST & WebSocket server |
| **Database** | MongoDB Atlas + Mongoose 9 (with `2dsphere` geospatial & partial unique indexes) | `backend/src/*/schemas/` |
| **Phone Auth / OTP** | Firebase Authentication JS SDK (Client) + `firebase-admin` (Backend token verification) | `frontend/src/lib/firebase.js`, `backend/src/common/firebase/firebase-admin.service.ts` |
| **Email** | Resend REST API (`https://api.resend.com/emails`) via native `fetch` | `backend/src/common/email/email.service.ts` |
| **Media Storage / CDN** | Cloudinary (`v2` SDK) — public images & private `authenticated` KYC files | `backend/src/cloudinary/cloudinary.service.ts` |
| **SMS (Legacy / Optional)** | `SmsService` (MSG91 Flow API) exists in `backend/src/common/sms/sms.service.ts`, **unused by current controllers** (`AuthModule` uses `FirebaseAdminService` + `EmailService`) | `backend/src/common/sms/sms.service.ts` |
| **Hosting & Edge** | Vercel (Frontend SPA) + Render (Backend Node service) + Cloudflare (DNS, TLS, CDN proxy) | `frontend/vercel.json`, external hosting |

---

## 3. High-Level System Architecture

```mermaid
flowchart LR
  Browser["Browser (React + Vite SPA)<br/>www.mtpocket.in (Vercel Edge)"]
  FirebaseClient["Firebase Auth + reCAPTCHA<br/>(Client Phone OTP)"]
  Cloudflare["Cloudflare Proxy / DNS<br/>api.mtpocket.in"]
  NestAPI["NestJS Backend + Socket.IO<br/>(Render)"]
  Atlas["MongoDB Atlas<br/>(Users, Loans, Chat, KYC, Audit)"]
  FirebaseAdmin["Firebase Admin SDK<br/>(ID Token Verification)"]
  Cloudinary["Cloudinary<br/>(Public Media + Private KYC)"]
  Resend["Resend API<br/>(OTP, KYC & Support Emails)"]

  Browser -- "REST (/api/*) + WS (/chat)" --> Cloudflare --> NestAPI
  Browser -- "Phone OTP + reCAPTCHA" --> FirebaseClient
  Browser -- "Asset CDN Reads" --> Cloudinary
  NestAPI -- "Mongoose Queries + 2dsphere" --> Atlas
  NestAPI -- "verifyIdToken(idToken)" --> FirebaseAdmin
  NestAPI -- "Upload / Signed KYC Fetch" --> Cloudinary
  NestAPI -- "HTTPS POST /emails" --> Resend
```

---

## 4. End-to-End Request Lifecycle

```mermaid
sequenceDiagram
  autonumber
  participant B as Browser (React SPA)
  participant G as NestJS Global Prefix (/api) + CORS + ValidationPipe
  participant J as JwtAccessGuard / JwtAccessStrategy
  participant C as Feature Controller & Guard
  participant S as Service + Mongoose
  participant DB as MongoDB Atlas

  B->>G: Request with Authorization: Bearer <accessToken> (+ cookies)
  G->>J: Validate JWT signature & expiry
  J->>DB: Re-fetch user (phone, role, systemRole, accountStatus)
  alt User deleted or suspended/banned
    DB-->>J: missing or accountStatus != active
    J-->>B: 401 Unauthorized
  else Active user
    DB-->>J: Live req.user attached
    J->>C: Check RolesGuard / PermissionGuard / FullyVerifiedGuard
    C->>S: Execute validated DTO logic
    S->>DB: Query / Mutate collection(s)
    DB-->>S: Result
    S-->>B: JSON response (or StreamableFile for KYC)
  end
```

### Key Architectural Pattern: Live Database Re-Check in Auth
Unlike stateless JWT setups that trust token claims until expiry, MT Pocket's [JwtAccessStrategy](../backend/src/auth/strategies/jwt.access.strategy.ts) queries MongoDB (`findById(payload.sub).select('phone role systemRole accountStatus').lean()`) on every authenticated request, and [FullyVerifiedGuard](../backend/src/auth/guards/fully-verified.guard.ts) re-checks `emailVerified` before loan actions. If an admin promotes a user to `reviewer`/`super_admin`, suspends them, or revokes verification, the change takes effect **immediately on the next HTTP request or Socket handshake**.

---

## 5. Repository Structure

```text
MT Pocket/
├── backend/                     # NestJS 11 REST + WebSocket backend
│   ├── src/
│   │   ├── auth/                # Email/Password/Firebase OTP Auth, JWT access & refresh
│   │   ├── users/               # Own profile, public profile view, phone E.164 normalization
│   │   ├── Loan/                # Loan requests, lender offers, 2dsphere geo & text search
│   │   ├── chat/                # Conversations, messages, Socket.IO /chat gateway, media upload
│   │   ├── verification/        # Versioned KYC document + selfie upload, RBAC, audit logs
│   │   ├── admin/               # Super-admin user lifecycle (suspend, unsuspend, ban)
│   │   ├── reports/             # User safety reporting, auto-flagging, admin review
│   │   ├── Block/               # Two-way user blocking
│   │   ├── support/             # Support tickets + Resend notifications
│   │   ├── notifications/       # User & admin-only notification feeds
│   │   ├── cloudinary/          # Cloudinary SDK setup, image compression, private KYC URLs
│   │   └── common/              # FirebaseAdminService, EmailService (Resend), OTP utils, SmsService
│   ├── .env.example
│   └── package.json
├── frontend/                    # React 19 + Vite 8 + Tailwind v4 SPA
│   ├── src/
│   │   ├── pages/               # Route views (Home, MarketPlace, Dashboard, Profile, Settings, Chat, AdminDashboard...)
│   │   ├── components/          # Shared UI, guards (RequireAuth/RequireAdmin), layouts, Policy blocks
│   │   ├── context/             # AuthContext (silent refresh + lazy Socket.IO lifecycle)
│   │   ├── hooks/               # Theme provider (UseTheme) & contact helpers
│   │   └── lib/                 # api.js HTTP client, firebase.js OTP wrapper, phone.js, Socket.jsx
│   ├── vercel.json              # Vercel SPA rewrites + /assets/* immutable cache headers
│   ├── .env.example
│   └── package.json
├── docs/                        # Developer handover documentation (this folder)
├── MT_POCKET_COMPLETE_PERFORMANCE_REPORT.md
└── README.md
```
