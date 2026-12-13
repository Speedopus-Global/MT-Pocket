# Backend Documentation (NestJS)

The backend lives in `backend/` and is built with **NestJS 11**, **Express 5**, **Mongoose 9**, **Passport JWT**, and **Socket.IO**.

---

## 1. Bootstrap & Request Pipeline ([backend/src/main.ts](../backend/src/main.ts))

Every HTTP request enters through `bootstrap()` in `src/main.ts`:
1. `x-powered-by` disabled; security headers middleware sets `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, and `Strict-Transport-Security` (in `production`).
2. `app.setGlobalPrefix('api')` — **all REST controllers live under `/api/*`** (whereas WebSocket `/chat` mounts directly on the HTTP server).
3. `cookieParser()` — parses the HTTP-only `mtp_refresh` refresh cookie.
4. `app.enableCors({ origin: process.env.FRONTEND_URL || 'http://localhost:5173', credentials: true })`.
5. Global `ValidationPipe`: `{ whitelist: true, forbidNonWhitelisted: false, transform: true, transformOptions: { enableImplicitConversion: true } }` — strips unknown properties cleanly while transforming primitive query/body types.

---

## 2. Authentication, JWT Flow & Guards

```mermaid
sequenceDiagram
  autonumber
  participant C as Client (React)
  participant AC as AuthController
  participant AS as AuthService
  participant JS as JwtAccessStrategy
  participant DB as MongoDB

  C->>AC: Login / Register Complete / POST /api/auth/refresh
  AC->>AS: issueTokens(user)
  AS->>DB: Store bcrypt hash of 30d refreshToken (with randomUUID jti)
  AS-->>C: JSON { accessToken (15m JWT), user } + Set-Cookie: mtp_refresh (HttpOnly, path=/api/auth)
  Note over C,JS: Later API call: Authorization: Bearer <accessToken>
  C->>JS: JwtAccessGuard invokes passport-jwt strategy
  JS->>DB: Live check user (phone, role, systemRole, accountStatus)
  alt active user
    JS-->>AC: Attaches req.user = { sub, phone, role, systemRole, accountStatus }
  else deleted/suspended/banned
    JS-->>C: 401 Unauthorized
  end
```

### Guards & Strategies Reference
| Guard / Strategy | File | Behavior |
|---|---|---|
| `JwtAccessGuard` + `JwtAccessStrategy` | [jwt-access.guard.ts](../backend/src/auth/guards/jwt-access.guard.ts), [jwt.access.strategy.ts](../backend/src/auth/strategies/jwt.access.strategy.ts) | Validates `15m` Bearer JWT and re-fetches `phone, role, systemRole, accountStatus` live from MongoDB. |
| `OptionalJwtAccessGuard` | [optional-jwt-access.guard.ts](../backend/src/auth/guards/optional-jwt-access.guard.ts) | Populates `req.user` if a valid Bearer token is present; lets anonymous callers proceed without error (`GET /loan-requests/search`, `GET /loan-requests/:id`, `POST /support/tickets`). |
| `JwtRefreshGuard` + `JwtRefreshStrategy` | [jwt.refresh-guard.ts](../backend/src/auth/guards/jwt.refresh-guard.ts), [jwt.refresh.strategy.ts](../backend/src/auth/strategies/jwt.refresh.strategy.ts) | Reads `mtp_refresh` cookie (`path: '/api/auth'`), verifies JWT, and compares token against `user.refreshTokenHash` (single-use rotation: mismatch invalidates `refreshTokenHash`). |
| `FullyVerifiedGuard` | [fully-verified.guard.ts](../backend/src/auth/guards/fully-verified.guard.ts) | Applied on loan creation, offer acceptance, and offer submission; re-queries `email` and `emailVerified` from DB and returns HTTP `403` with `{ requiresFullVerification: true, verificationStatus }` when unverified. |
| `RolesGuard` + `PermissionGuard` | [rbac.guard.ts](../backend/src/verification/guards/rbac.guard.ts) | Enforces `@RequireRoles('reviewer', 'super_admin')` and granular `@RequirePermission(...)` matrix (`user` vs `reviewer` vs `super_admin`). |

---

## 3. Feature Modules — Complete Breakdown

### Module 1: `AuthModule` (`backend/src/auth/`)
1. **What it does:** Handles multi-step registration (Email OTP or Firebase Phone OTP -> password/name/role/consent completion), Password login, Email OTP login, Firebase Phone login, Password reset, post-login email/phone verification, role selection, `/auth/me`, token refresh, and logout.
2. **Why it exists:** Centralizes identity, OTP lockout (`OTP_MAX_ATTEMPTS`), session rotation, and suspension enforcement.
3. **Frontend files:** [Login.jsx](../frontend/src/pages/Login.jsx), [Register.jsx](../frontend/src/pages/Register.jsx), [Settings.jsx](../frontend/src/pages/Settings.jsx), [AuthContext.jsx](../frontend/src/context/AuthContext.jsx), [firebase.js](../frontend/src/lib/firebase.js).
4. **Backend files:** `auth.controller.ts`, `auth.service.ts`, `auth.module.ts`, `dto/*.ts`, `guards/*.ts`, `strategies/*.ts`.
5. **DB collections:** `users`.
6. **External services:** Firebase (`FirebaseAdminService`), Resend (`EmailService`).
7. **Data flow:** Email OTPs are 6-digit hashes stored with 10m expiry on `users` (`otpHash`, `emailOtpHash`, `passwordResetOtpHash`) and mailed via `EmailService`; Phone OTP uses Firebase ID token verification; `issueTokens()` signs `15m` access JWT and `30d` HttpOnly cookie.
8. **API endpoints:** `/api/auth/*` (see [API_REFERENCE.md](./API_REFERENCE.md)).
9. **How to test:** `npm run test:fast` includes AuthService unit tests & full HTTP Auth + RBAC + Session integration tests.
10. **What could break:** Modifying `toPublicUser()` breaks frontend hydration (`Profile.jsx`/`Settings.jsx`/`AdminDashboard.jsx`); dropping `jti: randomUUID()` on refresh tokens breaks token rotation detection; removing `path: '/api/auth'` on cookies alters logout cookie clearing.

### Module 2: `UsersModule` (`backend/src/users/`)
1. **What it does:** Manages owner profile read/update (`GET/PUT /api/users/profile`), E.164 phone normalization (`normalizePhoneE164`), Cloudinary avatar upload, partial unique index migration (`onModuleInit`), and stranger public profiles (`GET /api/users/:id/public`).
2. **Why it exists:** Separates owner-private profile fields from public-safe peer profiles and protects sensitive hashes (`SENSITIVE_FIELDS`, `PUBLIC_PROFILE_FIELDS`).
3. **Frontend files:** [Settings.jsx](../frontend/src/pages/Settings.jsx), [Profile.jsx](../frontend/src/pages/Profile.jsx), [UserProfile.jsx](../frontend/src/pages/UserProfile.jsx).
4. **Backend files:** `user.controller.ts`, `user.service.ts`, `user.module.ts`, `dto/update-profile.dto.ts`, `dto/upload-document.dto.ts`, `schemas/user.schema.ts`.
5. **DB collections:** `users`, `blocks` (via `BlocksService`).
6. **External services:** Cloudinary (`uploadAvatar`).
7. **Data flow:** `UpdateProfileDto` trims/lowercases email, normalizes empty strings to `undefined`, validates phone regex & avatar Data URI cap; `UserController.updateProfile()` resets verification flags if email or normalized E.164 phone changed, checks duplicates, uploads avatar to Cloudinary (`NODE_ENV === 'production'` rejects base64 fallback), and returns `updatePublicProfileById()`.
8. **API endpoints:** `GET /api/users/profile`, `PUT /api/users/profile`, `GET /api/users/:id/public`.
9. **How to test:** `npm run test:fast` tests `normalizePhoneE164`, `UpdateProfileDto`, `updateProfile`, `findPublicById`, and index migration.
10. **What could break:** Replacing `findPublicProfileById` with `findById` leaks password/OTP hashes; removing partial unique index migration causes `E11000` on phone-only signups.

### Module 3: `LoanRequestsModule` (`backend/src/Loan/`)
1. **What it does:** Powers creation, editing, closing/cancelling, geospatial + keyword search, single-listing viewing, lender offer submission, offer acceptance, rejection, and withdrawal.
2. **Why it exists:** Core P2P marketplace engine matching borrowers and lenders while gating actions behind `FullyVerifiedGuard` and two-way `BlocksService`.
3. **Frontend files:** [MarketPlace.jsx](../frontend/src/pages/MarketPlace.jsx), [Dashboard.jsx](../frontend/src/pages/Dashboard.jsx), [Profile.jsx](../frontend/src/pages/Profile.jsx).
4. **Backend files:** `loan-request.controller.ts`, `loan-requests.service.ts`, `loan-requests.module.ts`, `dto/loan-request.dto.ts`, `schemas/loan-request.schema.ts`.
5. **DB collections:** `loanrequests`, `users`, `notifications`, `blocks`.
6. **External services:** Cloudinary (`uploadProductPhoto`).
7. **Data flow:** Unauthenticated `GET /api/loan-requests/search` omits `offers` and sets `Cache-Control: public, max-age=15, stale-while-revalidate=30`; authenticated calls exclude blocked users and set `Cache-Control: private, no-store`. Geo searches use `$geoWithin/$centerSphere`. Accepting one offer moves `status` to `'in_progress'` and triggers notifications without auto-rejecting other offers.
8. **API endpoints:** `/api/loan-requests/*`.
9. **How to test:** Tested via `test:fast` (`getById` offer leakage + `update` clearing tests) and live/local marketplace queries.
10. **What could break:** Switching `$geoWithin` to `$near` crashes paginated search (`countDocuments`); removing `.select('-offers')` or `getById` filtering leaks private lender offer terms to third parties.

### Module 4: `ChatModule` (`backend/src/chat/`)
1. **What it does:** Enables real-time 1:1 messaging per `(loanRequestId, lenderId)` pair via Socket.IO `/chat` plus REST fallbacks, inquiry message requests (`pending/accepted/declined`), typing/presence, read receipts, 15m edits, emoji reactions, delete-for-me, and file/photo attachments.
2. **Why it exists:** Allows borrowers and lenders to negotiate terms directly without sharing external phone/email until ready.
3. **Frontend files:** [Chat.jsx](../frontend/src/pages/Chat.jsx), [Socket.jsx](../frontend/src/lib/Socket.jsx), [AuthContext.jsx](../frontend/src/context/AuthContext.jsx).
4. **Backend files:** `chat.controller.ts`, `chat.gateway.ts`, `chat.service.ts`, `chat.module.ts`, `schemas/conversation.schema.ts`, `schemas/message.schema.ts`.
5. **DB collections:** `conversations`, `messages`, `users`, `loanrequests`, `blocks`, `notifications`.
6. **External services:** Cloudinary (`uploadChatMedia`).
7. **Data flow:** Socket handshake verifies Bearer JWT and live `accountStatus === 'active'`, joins `user:${userId}` room, and tracks multi-tab connections in `onlineUsers` Map. Sending messages persists to MongoDB, emits `new_message` + `conversation_updated`, and creates `new_message` notifications when recipient is offline.
8. **API & WS events:** REST `/api/chat/*`; Socket namespace `/chat` events `join_conversation`, `leave_conversation`, `send_message`, `edit_message`, `react_message`, `delete_for_me`, `typing`, `mark_read`.
9. **How to test:** Open two browsers/incognito sessions logged in as borrower and lender, connect via `Messages`, verify live delivery, reactions, edit, and offline notification.
10. **What could break:** Socket handshake does not use Passport—removing the manual `accountStatus` check lets suspended users keep chatting; forgetting ObjectId-to-string serialization breaks frontend sender alignment.

### Module 5: `VerificationModule` (`backend/src/verification/`)
1. **What it does:** Versioned KYC document + live selfie upload, SHA-256 duplicate-hash checking, Cloudinary image quality/blur detection, admin claim/view/stream/approve/reject/reupload workflow, email notifications, and immutable `DocumentAudit` logging.
2. **Why it exists:** Builds platform trust while isolating sensitive ID documents behind RBAC and streamed server-authenticated URLs.
3. **Frontend files:** [Settings.jsx](../frontend/src/pages/Settings.jsx) (`IdentityVerificationPage`), [AdminDashboard.jsx](../frontend/src/pages/AdminDashboard.jsx).
4. **Backend files:** `controllers/verification.controller.ts`, `controllers/admin-verification.controller.ts`, `services/verification.service.ts`, `services/document-audit.service.ts`, `guards/rbac.guard.ts`, `email-templates/kyc-emails.ts`, `schemas/*.ts`, `verification-module.ts`.
5. **DB collections:** `verificationdocuments`, `documentaudits`, `users`, `notifications`.
6. **External services:** Cloudinary (`type: 'authenticated'`), Resend (`EmailService`).
7. **Data flow:** User submits multipart `file` (max 8 MB) + `selfie` (max 5 MB). Backend uploads as private `authenticated` assets, stores document + audit entries, and streams bytes to `reviewer`/`super_admin` via `/api/admin/verification/:id/file` with `Cache-Control: no-store`.
8. **API endpoints:** `/api/verification/*`, `/api/admin/verification/*`.
9. **How to test:** Tested via RBAC tests in `test:fast` and uploading synthetic KYC docs as non-admin + inspecting queue as `super_admin` in Admin Dashboard.
10. **What could break:** Exposing `publicId` or `secureUrl` to clients violates document privacy; updating `user.identityVerified` outside `VerificationService` creates status drift.

### Module 6: `AdminModule`, `BlocksModule`, `ReportsModule`, `NotificationsModule`, `SupportModule`
- **`AdminModule` (`backend/src/admin/`):** `super_admin`-only user search (`escaped` regex), user detail lookup (`ADMIN_SENSITIVE_FIELDS` stripped), `suspend`, `unsuspend`, and `ban` (suspending/banning immediately clears `refreshTokenHash` and blocks requests on `JwtAccessStrategy`).
- **`BlocksModule` (`backend/src/Block/`):** Two-way block queries (`isBlockedEitherWay`, `getBlockedEitherWayUserIds`) consumed by Users, LoanRequests, and Chat modules.
- **`ReportsModule` (`backend/src/reports/`):** Logs abuse reports with IP/UA/device metadata, severity grading, 3-report auto-flagging, append-only `actionLog`, and admin review/dismiss endpoints.
- **`NotificationsModule` (`backend/src/notifications/`):** Splits personal notifications (`adminOnly: false`) from admin moderation alerts (`adminOnly: true`).
- **`SupportModule` (`backend/src/support/`):** Saves support tickets (`MTP-xxxxxx`), dispatches Resend confirmation & admin alert emails, and exposes `reviewer`/`super_admin` queue management.

---

## 4. How to Add a New Module / Endpoint Safely

1. Generate or create module folder under `backend/src/<feature>/` with `<feature>.module.ts`, `<feature>.controller.ts`, `<feature>.service.ts`, `dto/`, and `schemas/`.
2. Register the module in [app.module.ts](../backend/src/app.module.ts) `imports`.
3. Protect endpoints with `@UseGuards(JwtAccessGuard)` (or `OptionalJwtAccessGuard` if public) and add `@UseGuards(RolesGuard, PermissionGuard)` + `@RequireRoles(...)` for staff routes.
4. Create `class-validator` DTOs with explicit decorators—remember global `whitelist: true` strips any undecorated DTO fields!
5. Keep static GET routes (e.g., `mine/list`) **above** parameterized `:id` routes in controllers so NestJS never interprets static path segments as `:id`.
6. Never return raw Mongoose `User` documents to clients; filter through `SENSITIVE_FIELDS` or `toPublicUser()`.
7. Add corresponding methods in [frontend/src/lib/api.js](../frontend/src/lib/api.js) and run `npm run build` + `npm run test:fast`.
