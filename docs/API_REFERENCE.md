# MT Pocket API Reference

**Base REST Prefix:** `/api` (configured via `app.setGlobalPrefix('api')` in `backend/src/main.ts`)  
**Local Base URL:** `http://localhost:3000/api`  
**Production Base URL:** `https://api.mtpocket.in/api`  
**Authentication Header:** `Authorization: Bearer <accessToken>` (15-minute JWT)  
**Refresh Cookie:** `mtp_refresh` (`HttpOnly`, `path: '/api/auth'`, 30-day JWT rotated on `/api/auth/refresh`)  
**Real-Time WebSocket Namespace:** `/chat` directly on server origin (without `/api` prefix)

*(All sample IDs, emails, and phones below are synthetic placeholders.)*

---

## 1. Root / Health Check (`AppController`)

### `GET /api`
- **Auth:** Public
- **Response (`200`):** `"Hello World!"`

---

## 2. Authentication (`AuthController` — `/api/auth`)

### `POST /api/auth/register/request-otp`
- **Purpose:** Sends a 6-digit registration OTP to an email address via Resend. *(Phone numbers are rejected here—use Firebase client OTP + `/register/firebase-phone`.)*
- **Auth:** Public
- **Body:** `{ "identifier": "member@example.com" }`
- **Response (`201`):** `{ "message": "Verification code sent", "identifier": "member@example.com" }`
- **Errors:** `400` already registered / phone rejected.

### `POST /api/auth/register/verify-otp`
- **Purpose:** Verifies 6-digit email registration OTP (max 5 attempts, 10m TTL).
- **Auth:** Public
- **Body:** `{ "identifier": "member@example.com", "otp": "123456" }`
- **Response (`201`):** `{ "verified": true, "identifier": "member@example.com" }`
- **Errors:** `400` expired / incorrect / too many attempts.

### `POST /api/auth/register/firebase-phone`
- **Purpose:** Validates Firebase Phone Auth ID token and marks phone verified prior to completing registration.
- **Auth:** Public
- **Body (`FirebasePhoneTokenDto`):** `{ "firebaseIdToken": "<firebase-jwt>" }`
- **Response (`201`):** `{ "verified": true, "identifier": "+919999900001" }`
- **Errors:** `400` missing phone claim or phone already registered; `500` Firebase Admin uninitialized.

### `POST /api/auth/register/complete`
- **Purpose:** Finishes onboarding after Email or Firebase Phone OTP verification, sets password/name/role/consent audit metadata, and issues session tokens.
- **Auth:** Public (requires verified identifier)
- **Body (`RegisterCompleteDto`):**
  ```json
  {
    "identifier": "member@example.com",
    "password": "StrongPassword123",
    "fullName": "Aarav Sharma",
    "role": "borrower",
    "termsVersionHash": "tc_v2026_08_12",
    "privacyVersionHash": "pp_v2026_08_12"
  }
  ```
- **Response (`201`):** Sets `mtp_refresh` cookie + returns `{ "accessToken": "...", "user": { "id": "...", "fullName": "Aarav Sharma", "role": "borrower", "fullyVerified": true, "city": null, "state": null, ... } }`.
- **Errors:** `400` identifier not verified / password `< 6` chars / invalid role.

### `POST /api/auth/login/password`
- **Purpose:** Login with email or phone (`E.164` or 10-digit Indian format normalized) + password.
- **Auth:** Public
- **Body (`LoginPasswordDto`):** `{ "identifier": "member@example.com", "password": "StrongPassword123" }`
- **Response (`201`):** Sets `mtp_refresh` cookie + returns `{ "accessToken": "...", "user": { ... } }`.
- **Errors:** `401` invalid credentials; `403` account suspended or banned.

### `POST /api/auth/login/otp/request` & `POST /api/auth/login/otp/verify`
- **Purpose:** Email OTP passwordless login flow.
- **Auth:** Public
- **Body (request):** `{ "identifier": "member@example.com" }` -> **Body (verify):** `{ "identifier": "member@example.com", "otp": "123456" }`
- **Response (`201`):** Verify sets `mtp_refresh` cookie + `{ "accessToken": "...", "user": { ... } }`.
- **Errors:** `400`/`401` invalid OTP; `403` suspended/banned.

### `POST /api/auth/login/firebase-phone`
- **Purpose:** Logs in an existing user using a Firebase Phone Auth ID token.
- **Auth:** Public
- **Body:** `{ "firebaseIdToken": "<firebase-jwt>" }`
- **Response (`201`):** Sets `mtp_refresh` cookie + `{ "accessToken": "...", "user": { ... } }`.
- **Errors:** `401`/`404` unregistered phone; `403` suspended/banned.

### `POST /api/auth/forgot-password/request` & `POST /api/auth/forgot-password/reset`
- **Purpose:** Email OTP password reset. Revokes existing `refreshTokenHash` upon reset.
- **Auth:** Public
- **Body (request):** `{ "identifier": "member@example.com" }`
- **Body (reset):** `{ "identifier": "member@example.com", "otp": "123456", "newPassword": "NewPassword123" }`
- **Response (`201`):** `{ "message": "Password reset successfully" }`.

### `POST /api/auth/forgot-password/firebase-phone-reset`
- **Purpose:** Phone password reset verified via Firebase ID token; revokes existing `refreshTokenHash`.
- **Auth:** Public
- **Body (`FirebasePhoneResetPasswordDto`):** `{ "firebaseIdToken": "<firebase-jwt>", "newPassword": "NewPassword123" }`
- **Response (`201`):** `{ "message": "Password reset successfully" }`.

### `POST /api/auth/email/request` & `POST /api/auth/email/verify`
- **Purpose:** Post-login email addition/verification (10m OTP).
- **Auth:** `JwtAccessGuard`
- **Body (request):** `{ "email": "member@example.com" }` | **Body (verify):** `{ "otp": "123456" }`
- **Verify Response (`201`):** `{ "emailVerified": true, "email": "member@example.com" }`.

### `POST /api/auth/phone/verify-firebase`
- **Purpose:** Post-login mobile verification using Firebase Phone ID token. Rejects numbers already owned by another account.
- **Auth:** `JwtAccessGuard`
- **Body:** `{ "firebaseIdToken": "<firebase-jwt>" }`
- **Response (`201`):** `{ "phoneVerified": true, "phone": "+919999900001" }`.

### `POST /api/auth/refresh`
- **Purpose:** Rotates refresh cookie (`mtp_refresh`) and issues a fresh access token + `user` object.
- **Auth:** `JwtRefreshGuard` (cookie-based)
- **Response (`201`):** Updates `mtp_refresh` cookie + `{ "accessToken": "...", "user": { ... } }`.
- **Errors:** `401` missing/expired/mismatched refresh cookie; `403` suspended/banned.

### `POST /api/auth/role`
- **Purpose:** Updates user's marketplace role (`borrower | lender | both`).
- **Auth:** `JwtAccessGuard`
- **Body:** `{ "role": "both" }` -> **Response (`201`):** `{ "role": "both" }`.

### `GET /api/auth/me`
- **Purpose:** Returns the caller's live public user profile (`toPublicUser` shape matching `/auth/refresh`).
- **Auth:** `JwtAccessGuard`
- **Response (`200`):** `{ "id": "...", "fullName": "...", "emailVerified": true, "phoneVerified": true, "fullyVerified": true, "city": "...", "state": "...", "createdAt": "..." }`.

### `POST /api/auth/logout`
- **Purpose:** Clears `mtp_refresh` cookie (`path: '/api/auth'`) and nulls `refreshTokenHash` in DB.
- **Auth:** `JwtAccessGuard`
- **Response (`201`):** `{ "message": "Logged out" }`.

---

## 3. Users (`UserController` — `/api/users`)

### `GET /api/users/profile`
- **Purpose:** Fetches logged-in owner's full profile (sensitive auth/KYC hashes stripped via `SENSITIVE_FIELDS`).
- **Auth:** `JwtAccessGuard`

### `PUT /api/users/profile`
- **Purpose:** Updates own profile (`fullName`, `email`, `phone`, `address`, `city`, `state`, `latitude`, `longitude`, `avatar` base64 image Data URI). Resets `emailVerified` / `phoneVerified` if changed; uploads avatar to Cloudinary (`production` forbids base64 DB fallback).
- **Auth:** `JwtAccessGuard`
- **Body (`UpdateProfileDto`):** `{ "fullName": "Aarav Sharma", "city": "Pune", "state": "Maharashtra", "address": "Kothrud, Pune", "latitude": 18.5074, "longitude": 73.8077 }`
- **Errors:** `400` duplicate email/phone, invalid phone, whitespace-only `fullName`, invalid avatar format/size; `500` Cloudinary failure in prod.

### `GET /api/users/:id/public`
- **Purpose:** Fetches another member's sanitized public profile (`fullName`, `avatarUrl`, `identityVerified`, `city`, `state`, `role`, `createdAt`). Returns `404` if blocked either way or not `active`.
- **Auth:** `JwtAccessGuard`

---

## 4. Loan Requests & Offers (`LoanRequestsController` — `/api/loan-requests`)

### `GET /api/loan-requests/search`
- **Purpose:** Searches open listings (`borrow` or `lend`) with pagination, category, `$text` keyword, and `$geoWithin` radius filtering. Filters blocked users when authenticated. Sets `Cache-Control: public, max-age=15, stale-while-revalidate=30` when anonymous, `private, no-store` when authenticated.
- **Auth:** `OptionalJwtAccessGuard`
- **Query Params:** `listingType` (`borrow | lend`), `category`, `keyword`, `page` (default `1`), `limit` (max `50`), `latitude`, `longitude`, `radiusKm`.
- **Response (`200`):** `{ "results": [...], "total": 12, "page": 1, "limit": 12, "pages": 1 }`.

### `GET /api/loan-requests/mine/list` & `GET /api/loan-requests/mine/offers-sent`
- **Purpose:** Returns listings created by caller (`mine/list`) or offers sent by lender (`mine/offers-sent`).
- **Auth:** `JwtAccessGuard`

### `GET /api/loan-requests/:id`
- **Purpose:** Fetches single listing details. Strips `offers` for guests, shows only caller's own offer for non-owners, and shows all offers to owner.
- **Auth:** `OptionalJwtAccessGuard`

### `POST /api/loan-requests`
- **Purpose:** Creates a borrow request or lender offer (enforces role vs `listingType`, uploads optional `imageUrl` base64 photo to Cloudinary).
- **Auth:** `JwtAccessGuard`, `FullyVerifiedGuard`
- **Body (`CreateLoanRequestDto`):** `{ "listingType": "borrow", "amount": 15000, "category": "education", "description": "Semester tuition", "interestRateHint": 8, "durationDays": 60, "city": "Pune", "state": "Maharashtra" }`
- **Errors:** `403` email unverified (`requiresFullVerification: true`) or role mismatch.

### `PUT /api/loan-requests/:id`
- **Purpose:** Edits an `open` listing owned by the caller (supports clearing `imageUrl`, `city`, `state`).
- **Auth:** `JwtAccessGuard`

### `PATCH /api/loan-requests/:id/close` & `PATCH /api/loan-requests/:id/cancel`
- **Purpose:** Transitions owned listing to `'closed'` or `'cancelled'` and appends to `statusHistory`.
- **Auth:** `JwtAccessGuard`

### `POST /api/loan-requests/offer`
- **Purpose:** Lender submits an offer (`{ loanRequestId, message?, offeredRate? }`) on an open request (blocks self-offers, borrowers, duplicate offers, and blocked users).
- **Auth:** `JwtAccessGuard`, `FullyVerifiedGuard`

### `PATCH /api/loan-requests/:id/offers/:offerId/accept`
- **Auth:** `JwtAccessGuard`, `FullyVerifiedGuard` (borrower owner only; moves parent request to `'in_progress'`).

### `PATCH /api/loan-requests/:id/offers/:offerId/reject` & `.../withdraw`
- **Auth:** `JwtAccessGuard` (`reject` = request owner; `withdraw` = offer sender).

---

## 5. Chat REST & Socket.IO (`ChatController` — `/api/chat` & Gateway `/chat`)

All `/api/chat/*` REST routes require `JwtAccessGuard`:
- `GET /api/chat/conversations` — List caller's threads.
- `GET /api/chat/conversations/for-offer/:loanRequestId/:lenderId` — Get or create offer thread.
- `POST /api/chat/conversations/inquire/:loanId` — Body `{ initialMessage }`; creates inquiry message request.
- `POST /api/chat/conversations/:id/accept-request` & `.../decline-request` — Respond to inquiry request.
- `GET /api/chat/conversations/:id/messages?before=&limit=30` — Cursor-paginated message history.
- `POST /api/chat/conversations/:id/read` — Mark messages read.
- `POST /api/chat/conversations/:id/messages` — REST fallback to send text/media message.
- `POST /api/chat/upload` — Multipart `file` (`<= 15 MB`) uploaded to Cloudinary.
- `POST /api/chat/messages/:id/edit` — Body `{ text }` (allowed within 15 minutes).
- `POST /api/chat/messages/:id/react` — Body `{ emoji }`.
- `DELETE /api/chat/messages/:id/for-me` — Hide message for caller.

**Socket.IO (`/chat` namespace, handshake `auth: { token }`):**
- Client emits: `join_conversation`, `leave_conversation`, `send_message`, `edit_message`, `react_message`, `delete_for_me`, `typing`, `mark_read`.
- Server emits: `new_message`, `conversation_updated`, `message_edited`, `message_reacted`, `presence`, `typing`, `read_receipt`.

---

## 6. KYC Verification (`VerificationController` & `AdminVerificationController`)

- `POST /api/verification/document` (`JwtAccessGuard`) — Multipart form: `file` (`<= 8 MB`, JPG/PNG/WEBP/PDF), `selfie` (`<= 5 MB`, JPG/PNG/WEBP), `documentType` (`aadhaar | pan | passport | driving_license`).
- `GET /api/verification/status` (`JwtAccessGuard`) — Current KYC version & status.
- `GET /api/verification/history` (`JwtAccessGuard`) — User's historical KYC versions.

**Admin Verification (`/api/admin/verification`, requires `JwtAccessGuard`, `RolesGuard`, `PermissionGuard` for `reviewer` or `super_admin`):**
- `GET /api/admin/verification/queue?status=pending&page=1&limit=20` (`kyc:view_queue`)
- `POST /api/admin/verification/:id/claim` (`kyc:claim_for_review`)
- `GET /api/admin/verification/:id/file?download=1` (`kyc:view_document`, streams document with `Cache-Control: no-store`)
- `GET /api/admin/verification/:id/selfie?download=1` (`kyc:view_document`, streams selfie)
- `POST /api/admin/verification/:id/approve` (`kyc:approve`)
- `POST /api/admin/verification/:id/reject` (`kyc:reject`, body `{ reason }`)
- `POST /api/admin/verification/:id/reupload` (`kyc:request_reupload`, body `{ reason }`)
- `GET /api/admin/verification/:id/audit` (`kyc:view_audit_trail`)

---

## 7. Admin Users, Safety, Notifications & Support

### Admin Users (`AdminController` — `/api/admin`, `super_admin` permissions)
- `GET /api/admin/users?page=1&limit=20&search=` (`user:view_all`)
- `GET /api/admin/users/:id` (`user:view_all`)
- `POST /api/admin/users/:id/suspend` (`user:suspend`, body `{ reason }`)
- `POST /api/admin/users/:id/unsuspend` (`user:unsuspend`)
- `POST /api/admin/users/:id/ban` (`user:ban`)

### Blocks (`BlocksController` — `/api/blocks`, `JwtAccessGuard`)
- `POST /api/blocks/:userId` | `DELETE /api/blocks/:userId` | `GET /api/blocks/mine` | `GET /api/blocks/mine/ids`

### Reports (`ReportsController` & `AdminReportsController`)
- `POST /api/reports` (`JwtAccessGuard`) — Body (`FileReportDto`): `{ reportedUserId, reason, details?, reportContext? }`
- `GET /api/reports/mine` (`JwtAccessGuard`)
- `GET /api/admin/reports?status=open&severity=&page=1&limit=20` (`reviewer` + `super_admin`: `report:view`)
- `POST /api/admin/reports/:id/review` (`super_admin`: `report:review`, body `{ adminNotes }`)
- `POST /api/admin/reports/:id/dismiss` (`super_admin`: `report:dismiss`, body `{ note }`)

### Notifications (`NotificationsController` — `/api/notifications`, `JwtAccessGuard`)
- `GET /api/notifications?adminOnly=true|false`
- `GET /api/notifications/unread-count?adminOnly=true|false`
- `PUT /api/notifications/:id/read`
- `PUT /api/notifications/read-all?adminOnly=true|false`

### Support (`SupportController` — `/api/support`)
- `POST /api/support/tickets` (`OptionalJwtAccessGuard`) — Body (`CreateSupportTicketDto`): `{ senderEmail?, senderName?, category?, subject?, message }`
- `GET /api/support/my-tickets` (`JwtAccessGuard`)
- `GET /api/support/admin/tickets?status=&category=&page=1&limit=20` (`RolesGuard`: `reviewer | super_admin`)
- `PATCH /api/support/admin/tickets/:id/status` (`RolesGuard`: `reviewer | super_admin`, body `{ status, adminNotes? }`)
