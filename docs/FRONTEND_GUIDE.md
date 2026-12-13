# Frontend Documentation (React 19 + Vite 8)

The frontend is a Single-Page Application (SPA) in `frontend/` using **React 19**, **Vite 8**, **React Router 7**, **Tailwind CSS v4**, **Framer Motion**, and **Socket.IO Client**.

---

## 1. Entry Point & Application Routing

- Entry HTML: [frontend/index.html](../frontend/index.html) (loads Google Fonts `Plus Jakarta Sans` & `Inter`, optimized Cloudinary favicon `f_auto,q_auto`, `#root`, and the global `#recaptcha-container`).
- Root Bootstrap: [frontend/src/main.jsx](../frontend/src/main.jsx) wraps `<App />` inside `next-themes` (`ThemeProvider`).
- Routing & Code Splitting: [frontend/src/App.jsx](../frontend/src/App.jsx).

### Route Map

| Path | Page Component | Access / Layout | Loading Strategy |
|---|---|---|---|
| `/`, `/how-it-works`, `/trust-safety`, `/trust`, `/faq`, `/contact` | [Home.jsx](../frontend/src/pages/Home.jsx) | Public (`Layout`) | Eager hero; 7 below-fold sections + modal deferred via `React.lazy` + `IntersectionObserver` |
| `/marketplace` | [MarketPlace.jsx](../frontend/src/pages/MarketPlace.jsx) | Public (enhanced when logged in) | `React.lazy` |
| `/users/:id` | [UserProfile.jsx](../frontend/src/pages/UserProfile.jsx) | Prompts login if logged out | `React.lazy` |
| `/login`, `/register` | [Login.jsx](../frontend/src/pages/Login.jsx), [Register.jsx](../frontend/src/pages/Register.jsx) | Public guests | `React.lazy` |
| `/dashboard` | [Dashboard.jsx](../frontend/src/pages/Dashboard.jsx) | `RequireAuth` + `DashboardLayout` (lazy) | `React.lazy` |
| `/dashboard/profile` | [Profile.jsx](../frontend/src/pages/Profile.jsx) | `RequireAuth` + `DashboardLayout` | `React.lazy` |
| `/dashboard/settings` | [Settings.jsx](../frontend/src/pages/Settings.jsx) | `RequireAuth` + `DashboardLayout` | `React.lazy` |
| `/dashboard/messages`, `/chat`, `/messages` | [Chat.jsx](../frontend/src/pages/Chat.jsx) | `RequireAuth` + `DashboardLayout` (or redirects) | `React.lazy` |
| `/dashboard/support`, `/support` | [HelpAndSupport.jsx](../frontend/src/pages/HelpAndSupport.jsx) | Member / Public (`Layout`) | `React.lazy` |
| `/admin` | [AdminDashboard.jsx](../frontend/src/pages/AdminDashboard.jsx) | `RequireAdmin` (`reviewer` or `super_admin`) | `React.lazy` |
| `/terms`, `/privacy`, `/kyc-consent`, `/refund`, `/cookie-policy`, `/community-guidelines`, `/about` | Policy / About pages | Public static info | `React.lazy` |
| `/unauthorized`, `*` | `Unauthorized.jsx`, `NotFound.jsx` | Fallback routes | `React.lazy` |

---

## 2. State Management, Auth & Protected Routes

### `AuthContext` ([frontend/src/context/AuthContext.jsx](../frontend/src/context/AuthContext.jsx))
- Holds `accessToken` **in React memory only** (never written to `localStorage`/`sessionStorage`, minimizing XSS token theft).
- On app mount, calls `api.refresh()` (`POST /api/auth/refresh` with `credentials: 'include'`) to silently restore session from the `mtp_refresh` HttpOnly cookie.
- Exposes `{ accessToken, user, isLoading, completeLogin, updateUser, setRole, logout }`.
- Lazily imports `lib/Socket.jsx` and opens `/chat` Socket.IO connection **only when `accessToken` is present** (so unauthenticated public visitors never download `socket.io-client`).

### Route Guards
- [RequireAuth.jsx](../frontend/src/components/guards/RequireAuth.jsx): Waits for `isLoading` refresh check, then redirects unauthenticated users to `/login` (preserving `location` in router state).
- [RequireAdmin.jsx](../frontend/src/components/guards/RequireAdmin.jsx): Permits `user.systemRole` in `['reviewer', 'super_admin']`; redirects others to `/unauthorized`.

---

## 3. API Client ([frontend/src/lib/api.js](../frontend/src/lib/api.js))

All REST requests flow through helpers pointing to `import.meta.env.VITE_API_URL || 'http://localhost:3000/api'`:
- `request(path, opts)`: JSON requests with `credentials: 'include'`. On `403` verification gates, attaches `err.requiresFullVerification` and `err.verificationStatus` so components can render `<VerificationBanner />` instead of generic error text.
- `requestMultipart(path, opts)`: Sends `FormData` without overriding `Content-Type` (browser sets multipart boundary) for KYC files and chat media uploads.
- `requestBlob(path, opts)`: Streams binary KYC document/selfie responses (`Blob`) for Admin Dashboard preview/download.

---

## 4. Key Screens & Where to Find Features

| Screen / Feature | File Path | Notes for Developers |
|---|---|---|
| **Landing Page** | [Home.jsx](../frontend/src/pages/Home.jsx), `TrustStripe.jsx`, `HowitWorks.jsx`, `FeatureSection.jsx`, `TrustSafetySection.jsx`, `Testimonials.jsx`, `Faq.jsx`, `ContactSection.jsx` | `ContactSection` uses `dotted-map` (~406 kB) and `TrustStripe` uses `gsap`; keep them inside `DeferredSection` (`IntersectionObserver`) so landing initial bundle stays small (~350 kB). |
| **Marketplace & Filters** | [MarketPlace.jsx](../frontend/src/pages/MarketPlace.jsx) | Supports switching `Borrow Requests` vs `Lender Offers`, keyword search, categories, amount/duration filters, optional GPS radius filtering, sending offers, and chat inquiry initiation. |
| **Member Dashboard** | [Dashboard.jsx](../frontend/src/pages/Dashboard.jsx) | Active listings overview, incoming offers, accept/reject actions (`OfferAcceptDialog`), notification drawer, and quick create/role toggles. |
| **Member Profile** | [Profile.jsx](../frontend/src/pages/Profile.jsx) | Syncs profile from `/users/profile`, renders KYC/Email/Phone verification badges, city/state/joined date, user listings (with Edit/Close modal) and sent offers. |
| **Account Settings & KYC Upload** | [Settings.jsx](../frontend/src/pages/Settings.jsx) | **Core Profile Details** uses explicit Read-Only (`Saved`) -> `Edit Details` -> `Save Details`/`Cancel` state (`isEditing`) with distinct React `key`s (`key="edit-details-btn"` / `key="save-details-btn"`) to prevent DOM reuse auto-submission; inline Email OTP & Firebase Phone OTP verification; Nominatim GPS reverse-geocoding; `IdentityVerificationPage` KYC upload modal. |
| **Real-Time Messages** | [Chat.jsx](../frontend/src/pages/Chat.jsx), [Socket.jsx](../frontend/src/lib/Socket.jsx) | Uses `/chat` Socket.IO events with REST fallback (`sendChatMessage`, `getChatMessages`), optimistic message ack handling, 15m edits, emoji reactions, and Cloudinary attachments (`uploadChatMedia`). |
| **Admin Dashboard** | [AdminDashboard.jsx](../frontend/src/pages/AdminDashboard.jsx) | Tabbed portal: KYC verification queue (claim, view ID + selfie blob streams, approve/reject/reupload, audit timeline), Users management (`super_admin`), Abuse Reports moderation, and Support Tickets. |
| **Responsive Navigation & Mobile Drawer** | [DashboardLayout.jsx](../frontend/src/components/layout/DashboardLayout.jsx), [index.css](../frontend/src/index.css) | Sticky desktop sidebar uses `md:sticky md:top-0 md:self-start`, while ancestors use `overflow-x: clip` (never `overflow-x: hidden`, which breaks `position: sticky`) and `h-dvh max-h-dvh` on mobile drawers. |

---

## 5. How to Add a New Page or Integration

1. Add the page component under `frontend/src/pages/YourPage.jsx`.
2. Add its lazy import (`const YourPage = lazy(() => import('./pages/YourPage.jsx'))`) and `<Route />` inside [App.jsx](../frontend/src/App.jsx) (under `RequireAuth`, `RequireAdmin`, or `Layout` as needed).
3. Add navigation links in [DashboardLayout.jsx](../frontend/src/components/layout/DashboardLayout.jsx) or [Navbar.jsx](../frontend/src/components/layout/Navbar.jsx).
4. Add typed/structured fetch wrappers in [api.js](../frontend/src/lib/api.js).
5. Run `npm run lint` (`oxlint`), `npm run test`, and `npm run build` inside `frontend/` before committing.
