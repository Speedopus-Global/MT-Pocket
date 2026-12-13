# Cloudinary Media Storage & CDN Guide

MT Pocket uses **Cloudinary** (`cloudinary` Node SDK v2.10.0) for **both** public CDN media (avatars, product photos, chat attachments, brand logo) and **private access-controlled KYC documents & selfies**.

---

## 1. Account Setup & Required Environment Variables

Create a free/paid account at [Cloudinary](https://cloudinary.com/), open **Programmable Media -> Dashboard**, and copy these values into `backend/.env` and Render Environment Variables:

| Variable | Side | Purpose |
|---|---|---|
| `CLOUDINARY_CLOUD_NAME` | Backend | Cloud name identifying your Cloudinary media namespace |
| `CLOUDINARY_API_KEY` | Backend | Server API key for authenticated uploads, transforms, and deletion |
| `CLOUDINARY_API_SECRET` | Backend | Private signing secret (never expose to frontend!) |

Configured globally at startup in [cloudinary.provider.ts](../backend/src/cloudinary/cloudinary.provider.ts) and consumed in [cloudinary.service.ts](../backend/src/cloudinary/cloudinary.service.ts).

---

## 2. Upload Flows & Asset Security Matrix

| Asset Type | Upload Method (`CloudinaryService`) | Delivery Access | Folder Path | Constraints / Transforms Applied |
|---|---|---|---|---|
| **Profile Avatar** | `uploadAvatar(base64)` via `PUT /api/users/profile` | Public CDN URL (`secure_url`) | `mtpocket/avatars` | `width: 400, height: 400, crop: 'fill', quality: 'auto', fetch_format: 'auto'`; DTO cap ~8 MB base64 (`PNG/JPG/WEBP/GIF`). *Dev-only base64 DB fallback if upload fails; blocked in `NODE_ENV=production`.* |
| **Loan Collateral / Product Photo** | `uploadProductPhoto(base64)` via `POST/PUT /api/loan-requests` | Public CDN URL | `mtpocket/products` | `width: 1200, height: 1200, crop: 'limit', quality: 'auto', fetch_format: 'auto'`; frontend cap 5 MB. |
| **Chat Attachments** | `uploadChatMedia(buffer, mime, name, userId)` via `POST /api/chat/upload` | Public CDN URL | `mtpocket/chat/<userId>` | Multer limit **15 MB** (`chat.controller.ts`). Images (`image/*`) apply `width: 1600, height: 1600, crop: 'limit', quality: 'auto', fetch_format: 'auto'`. Non-images upload with `resource_type: 'raw'`. |
| **KYC ID Document** | `uploadDocument(buffer, mime, userId, version)` via `POST /api/verification/document` | **Private (`type: 'authenticated'`)** | `mtpocket/documents/<userId>` | Multer max **8 MB**; `JPG/PNG/WEBP/PDF`; `quality_analysis: true` (returns `blurScore` 0–100) + `image_metadata: true` + `SHA-256` hash. |
| **KYC Live Selfie** | `uploadSelfie(buffer, mime, userId, version)` via `POST /api/verification/document` | **Private (`type: 'authenticated'`)** | `mtpocket/selfies/<userId>` | Multer max **5 MB**; `JPG/PNG/WEBP` only; `resource_type: 'image'`, `type: 'authenticated'`. |

---

## 3. Private KYC Delivery & Audit Flow

```mermaid
flowchart LR
  User["User uploads ID + Selfie"] --> Nest["VerificationController<br/>(Multer memory buffer)"]
  Nest --> Cloud["Cloudinary<br/>type: 'authenticated'"]
  Admin["Reviewer / Super Admin clicks View"] --> AdminCtrl["AdminVerificationController<br/>(JWT + RolesGuard + PermissionGuard)"]
  AdminCtrl --> Aud["DocumentAuditService<br/>(log IP, UA, timestamp)"]
  AdminCtrl --> Sign["getSignedFetchUrl(publicId)<br/>signed 1-time backend URL"]
  Sign --> Cloud
  Cloud --> AdminCtrl
  AdminCtrl -- "StreamableFile (Cache-Control: no-store)" --> Admin
```

- Direct requests to a KYC document's `secureUrl` return `403` because `type: 'authenticated'` blocks anonymous CDN reads.
- `getSignedFetchUrl()` is strictly backend-only; the browser receives streamed bytes (`StreamableFile`) through `/api/admin/verification/:id/file` and `/selfie` after permission validation and audit logging.

---

## 4. Brand Logo & Static Delivery Optimization

- Frontend assets referencing the brand logo (`logo_pvvfwz.png` in [index.html](../frontend/index.html), `Login.jsx`, `Register.jsx`, and `MarketPlace.jsx`) use `f_auto,q_auto` (`https://res.cloudinary.com/<your-cloud-name>/image/upload/f_auto,q_auto/v1787051288/logo_pvvfwz.png`), cutting delivery payload by ~81.8% (WebP).

---

## 5. Deletion Behavior & Safe Testing

- **KYC Resubmission / Archival:** Old KYC versions are marked `status: 'archived', isCurrent: false` in MongoDB—Cloudinary files are preserved for compliance history unless `deleteDocument(publicId, resourceType)` is explicitly called (`cloudinary.uploader.destroy(..., { type: 'authenticated' })`).
- **Safe Developer Testing:**
  - Always use a separate dev Cloudinary account or upload test assets under an isolated folder (e.g., `mtpocket/dev-test`) and call `cloudinary.uploader.destroy(publicId, { resource_type })` right after verifying.
  - Never delete `mtpocket/documents/*` or `mtpocket/products/*` assets belonging to real users.

---

## 6. Common Upload Errors & Fixes

| Error | Cause & Solution |
|---|---|
| `Failed to upload profile photo` (HTTP 500 in prod) | Check `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` in Render env vars (trailing spaces or wrong cloud name fail uploads). |
| `Avatar image is too large` / `File too large` | Avatar DTO caps base64 length at `11 * 1024 * 1024` (~8 MB binary); KYC docs cap at 8 MB, selfies 5 MB, chat files 15 MB. |
| `Only JPG, PNG, WEBP, or PDF files are accepted` | Unsupported MIME type in `VerificationController`. Convert scans to JPG/PNG/WEBP/PDF. |
| Admin KYC image preview fails (`403` / broken image) | Ensure `CLOUDINARY_API_SECRET` is valid so `sign_url: true` generates valid fetch signatures. |
