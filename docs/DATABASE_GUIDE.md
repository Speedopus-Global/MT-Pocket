# Database Guide — MongoDB Atlas & Mongoose

MT Pocket stores all application state in **MongoDB Atlas** accessed through **Mongoose 9** (`@nestjs/mongoose`).

---

## 1. Connection Architecture

- Connected in [backend/src/app.module.ts](../backend/src/app.module.ts) via `MongooseModule.forRoot(process.env.MONGODB_URI)`.
- No multi-database sharding is used: all collections reside in the single database specified by `MONGODB_URI` (e.g., `mongodb+srv://<user>:<password>@<cluster>.mongodb.net/<dbname>?appName=mtpocket`).
- Never embed credentials or connection strings in source code or documentation.

---

## 2. Entity Relationship Overview

```mermaid
erDiagram
  User ||--o{ LoanRequest : "posts (borrowerId)"
  User ||--o{ VerificationDocument : "submits (userId)"
  VerificationDocument ||--o{ DocumentAudit : "logs immutable actions (verificationId)"
  User ||--o{ Notification : "receives (userId)"
  User ||--o{ Block : "blocks / blockedBy"
  User ||--o{ Report : "files / reportedUserId"
  User ||--o{ SupportTicket : "submits (optional userId)"
  LoanRequest ||--o{ Conversation : "has threads per lender (loanRequestId)"
  Conversation ||--o{ Message : "contains (conversationId)"
```

---

## 3. Collections & Schemas

### A. `users` ([user.schema.ts](../backend/src/users/schemas/user.schema.ts))
Stores core identity, auth credentials, profile, KYC summary, RBAC, moderation state, and legal consent audit fields:
- **Identifiers:** `phone` (`string`), `email` (`string`), `emailVerified`, `phoneVerified`. Both optional individually, enforced at validation time by `UserSchema.pre('validate')` requiring at least one of `phone` or `email`.
- **Auth Secrets (stripped in public queries via `SENSITIVE_FIELDS`):** `passwordHash`, `refreshTokenHash`, `otpHash`, `otpExpiresAt`, `otpAttempts`, `emailOtpHash`, `passwordResetOtpHash`, `phoneOtpHash` (and their expiry/attempt counters).
- **Profile & Geo:** `fullName`, `role` (`'borrower' | 'lender' | 'both' | 'unset'`), `avatarUrl`, `address` (private), `city` (public-safe), `state` (public-safe), `location` (`GeoJSON Point`: `{ type: 'Point', coordinates: [lng, lat] }`).
- **KYC Summary (denormalized by `VerificationService`):** `identityVerified`, `verificationStatus` (`'none' | 'pending' | 'under_review' | 'approved' | 'rejected' | 'reupload_required'`), `currentVerificationId`, `idDocumentType`, `idDocumentRejectionReason`.
- **RBAC & Moderation:** `systemRole` (`'user' | 'reviewer' | 'super_admin'`), `accountStatus` (`'active' | 'suspended' | 'banned'`), `suspensionReason`, `reportCount`, `lastActiveAt`.
- **Consent Audit:** `termsAcceptedAt`, `termsAcceptedIp`, `termsVersionHash`, `privacyVersionHash`.
- **Partial Unique Indexes (Critical):**
  - `{ phone: 1 }` with `{ unique: true, partialFilterExpression: { phone: { $type: 'string' } } }`
  - `{ email: 1 }` with `{ unique: true, partialFilterExpression: { email: { $type: 'string' } } }`
  - `{ location: '2dsphere' }`
  - `{ verificationStatus: 1 }`
  - *Why Partial Instead of Sparse:* Older MongoDB sparse indexes still collide on `{ email: null }` (`E11000 duplicate key error`). `UsersService.onModuleInit()` automatically drops legacy sparse `email_1` / `phone_1` indexes, `$unset`s any `null` email/phone values, and runs `syncIndexes()` to build partial unique indexes safely so phone-only users without an email never collide.

### B. `loanrequests` ([loan-request.schema.ts](../backend/src/Loan/schemas/loan-request.schema.ts))
- Holds both **borrow requests** (`listingType: 'borrow'`) and **lender offers** (`listingType: 'lend'`).
- Fields: `borrowerId` (`ObjectId -> User`), `listingType`, `amount`, `category` (`medical | education | business | personal | other`), `description`, `imageUrl` (Cloudinary URL), `interestRateHint`, `durationDays`, `city`, `state`, `location` (GeoJSON Point `[lng, lat]`), `status` (`open | in_progress | closed | cancelled`), embedded `offers[]`, and append-only `statusHistory[]`.
- **Indexes:**
  - `{ location: '2dsphere' }`
  - `{ status: 1, listingType: 1, createdAt: -1 }` (satisfies default marketplace sort without blocking in-memory `SORT`)
  - `{ status: 1, listingType: 1, category: 1, createdAt: -1 }`
  - Text index `{ description: 'text', city: 'text', state: 'text' }` named `loan_request_text_idx` (weights `5:2:1`).
- **Startup Migration:** `LoanRequestsService.onModuleInit()` backfills any historical records missing `listingType` to `'borrow'` so queries can filter `{ status: 'open', listingType: 'borrow' }` directly on the compound index.

### C. `verificationdocuments` & `documentaudits`
- [verification-document.schema.ts](../backend/src/verification/schemas/verification-document.schema.ts): Versioned KYC records (`version >= 1`, `isCurrent: true` for active submission). Stores `documentType`, Cloudinary metadata (`publicId`, `assetId`, `cloudinaryVersion`, `secureUrl`, `resourceType`), live selfie refs (`hasSelfie`, `selfiePublicId`, ...), `fileHash` (`SHA-256` for duplicate detection), `blurScore`, `qualityFlags`, `claimedBy`, `reviewedBy`.
- [document-audit.schema.ts](../backend/src/verification/schemas/document-audit.schema.ts): Immutable append-only audit log (`{ timestamps: false }`, explicit `timestamp`) recording every `upload`, `selfie_upload`, `view`, `download`, `review_start`, `approve`, `reject`, `reupload_request`, `duplicate_detected`, etc., along with actor role, IP, and User-Agent. Never expose `publicId` / `secureUrl` to clients—admin files stream through NestJS.

### D. `conversations` & `messages`
- [conversation.schema.ts](../backend/src/chat/schemas/conversation.schema.ts): One conversation per `(loanRequestId, lenderId)` enforced by unique compound index `{ loanRequestId: 1, lenderId: 1 }` plus `{ participantIds: 1, lastMessageAt: -1 }`. Supports message requests (`isRequest`, `requestedBy`, `requestStatus`).
- [message.schema.ts](../backend/src/chat/schemas/message.schema.ts): Messages with `status` (`sent | delivered | read`), optional Cloudinary media fields, 15-minute `isEdited`, `deletedFor[]`, and `reactions[]`. Uses cursor pagination via `{ conversationId: 1, _id: -1 }`.

### E. `blocks`, `reports`, `notifications`, `supporttickets`
- `blocks` ([Block.schema.ts](../backend/src/Block/schemas/Block.schema.ts)): One-way block document `{ blockerId, blockedUserId }` with unique index `{ blockerId: 1, blockedUserId: 1 }`. Services always query both directions (`isBlockedEitherWay`).
- `reports` ([report.schema.ts](../backend/src/reports/schemas/report.schema.ts)): User reports with `reason`, `severity`, `autoFlagged`, `reporterIp`, `reporterUserAgent`, `reporterDeviceId`, append-only `actionLog[]`, and compound indexes `{ severity: 1, status: 1, createdAt: -1 }` and `{ reportedUserId: 1, status: 1 }`.
- `notifications` ([notification.schema.ts](../backend/src/notifications/schemas/notification.schema.ts)): User + admin notifications (`adminOnly: boolean`) indexed on `{ userId: 1, adminOnly: 1, createdAt: -1 }` and `{ userId: 1, read: 1, createdAt: -1 }`.
- `supporttickets` ([support-ticket.schema.ts](../backend/src/support/schemas/support-ticket.schema.ts)): Unique `ticketId` (`MTP-xxxxxx`), `senderEmail`, `category`, `status`, `priority`, indexed on `{ createdAt: -1 }`.

---

## 4. Geospatial Queries (`2dsphere`)

- Both `User.location` and `LoanRequest.location` store GeoJSON `Point` coordinates in MongoDB's `[longitude, latitude]` order (`[lng, lat]`).
- **CRITICAL Query Implementation ([loan-requests.service.ts](../backend/src/Loan/loan-requests.service.ts)):**
  - `LoanRequestsService.search()` intentionally uses **`$geoWithin: { $centerSphere: [[lng, lat], radiusKm / 6378.1] }`** rather than `$near`.
  - **Why:** MongoDB forbids calling `countDocuments()` (and rejects combining `$text` keyword filters) alongside `$near`, which causes runtime `MongoServerError` crashes during paginated marketplace searches! `$geoWithin/$centerSphere` uses the `location_2dsphere` index cleanly with both `countDocuments()` and `$text` search.

---

## 5. Pagination, Filtering & Data Protection

- **Marketplace Search:** Offset pagination (`page`, `limit` capped at `Math.min(dto.limit ?? 20, 50)`) running `.find(filter).select('-offers')` and `.countDocuments(filter)` in parallel via `Promise.all`.
- **Chat Messages:** Backward cursor pagination by `_id < before` (`limit` messages) via `{ conversationId: 1, _id: -1 }`.
- **Strict Projection Rules:**
  - Always use `UsersService.findPublicProfileById()` (strips `SENSITIVE_FIELDS`) when returning a user's own profile—never return raw `findById()` to HTTP clients.
  - Use `UsersService.findPublicById()` (`PUBLIC_PROFILE_FIELDS`) when returning someone else's public profile—never leak `email`, `phone`, `address`, exact GPS coordinates, or `accountStatus`.
  - When retrieving a single loan (`LoanRequestsService.getById()`), third-party `offers[]` are stripped for unauthenticated callers and filtered to only the caller's own offer for non-owners.

---

## 6. Backup & Restore Considerations

- Rely on **MongoDB Atlas Continuous Cloud Backups / Automated Daily Snapshots** (available depending on Atlas cluster tier; M0 free tier provides limited/manual `mongodump` options, whereas M10+ supports continuous snapshots).
- When migrating collections with `mongorestore`, verify partial unique indexes (`phone_1`, `email_1`) and `2dsphere` indexes are recreated cleanly; restart the NestJS service so `onModuleInit()` verifies index state.

---

## 7. Common Database Errors & Debugging

| Error | Root Cause | Solution |
|---|---|---|
| `E11000 duplicate key error ... index: email_1 dup key: { email: null }` | Legacy sparse `email_1` index collided when multiple phone-only users had `email: null` | Restart backend (triggers `UsersService.onModuleInit()` index migration) or manually drop `email_1` / `$unset` `email: null` docs and run `syncIndexes()`. |
| `$near cannot be used with countDocuments` | Regression replacing `$geoWithin/$centerSphere` with `$near` | Always keep `$geoWithin: { $centerSphere: [[lng, lat], radiusKm / 6378.1] }`. |
| `MongoServerSelectionError` | Atlas IP allowlist blocked Render or local IP | Add developer IP for local dev or allowlisted Atlas egress / `0.0.0.0/0` (with strong DB password) for dynamic Render hosts. |
| `ReDoS` / regex crashes on Admin user search | Unescaped regex characters like `(` or `[` in search string | `AdminService` escapes regex special characters before building case-insensitive queries. |
