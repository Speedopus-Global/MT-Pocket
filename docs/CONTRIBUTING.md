# New Developer Contribution Guide

Follow these codebase conventions and safety checks before modifying MT Pocket.

---

## 1. Before Writing Code

1. Read [PROJECT_OVERVIEW.md](./PROJECT_OVERVIEW.md), [BACKEND_GUIDE.md](./BACKEND_GUIDE.md), and [FRONTEND_GUIDE.md](./FRONTEND_GUIDE.md) to locate the exact module and schema owning the behavior.
2. Search existing controllers, DTOs, and `frontend/src/lib/api.js` before inventing new routes—most core capabilities (blocking, reporting, notifications, audit trails, email templates) already exist as shared services.

---

## 2. Repository Conventions

- **Backend (`backend/src/`):**
  - NestJS modular layout (`<feature>/<feature>.module.ts`, `*.controller.ts`, `*.service.ts`, `dto/*.dto.ts`, `schemas/*.schema.ts`).
  - Use `class-validator` + `class-transformer` on every incoming DTO (`whitelist: true` is active globally).
  - Always place static controller routes (e.g., `@Get('mine/list')`) **above** dynamic parameter routes (`@Get(':id')`).
  - Enforce security invariants at the service/guard layer (`JwtAccessGuard`, `RolesGuard`, `PermissionGuard`, `FullyVerifiedGuard`, `BlocksService.isBlockedEitherWay`)—never rely solely on hiding buttons in React.
- **Frontend (`frontend/src/`):**
  - Functional React components with Tailwind CSS utility classes and shared UI primitives in `components/ui/`.
  - Keep `Home.jsx` lean (`React.lazy` + `IntersectionObserver` deferral for heavy below-fold libraries like `dotted-map` and `gsap`).
  - Always attach distinct `key` props when conditionally swapping `<button type="button">` and `<button type="submit">` inside forms.
  - Keep `overflow-x: clip` (never `overflow-x: hidden`) on ancestor layout wrappers so `position: sticky` sidebars work.

---

## 3. Running Linting, Tests & Builds

Before opening a PR or deploying:

```bash
# Backend verification
cd backend
npm run lint
npm run build
npm run test:fast   # (plus npm run test in non-OneDrive environments)

# Frontend verification
cd ../frontend
npm run lint        # oxlint (0 errors required)
npm run test        # if local tests/ folder exists
npm run build       # verify Vite bundle compiles cleanly
```

---

## 4. High-Risk Files (Do Not Edit Casually)

| File | Why Extra Care Is Required |
|---|---|
| [user.schema.ts](../backend/src/users/schemas/user.schema.ts) & [user.service.ts](../backend/src/users/user.service.ts) | Partial unique indexes (`email_1`, `phone_1`) prevent registration crashes; `SENSITIVE_FIELDS` and `PUBLIC_PROFILE_FIELDS` prevent PII/secret leaks. |
| [jwt.access.strategy.ts](../backend/src/auth/strategies/jwt.access.strategy.ts) & [rbac.guard.ts](../backend/src/verification/guards/rbac.guard.ts) | Live DB active-status check + admin permissions matrix protecting KYC & user moderation. |
| [loan-requests.service.ts](../backend/src/Loan/loan-requests.service.ts) | `$geoWithin` pagination safety, offer privacy stripping, and index-aligned search filters. |
| [verification.service.ts](../backend/src/verification/services/verification.service.ts) & `document-audit.schema.ts` | Source of truth for `identityVerified` and immutable KYC audit records. |
| [firebase.js](../frontend/src/lib/firebase.js) & [index.html](../frontend/index.html) | Single `#recaptcha-container` management—duplicating IDs breaks Phone OTP verification. |

---

## 5. Git & Pull Request Checklist

- **Never commit:** `.env`, `firebase-service-account.json`, local debug logs, or scratch test scripts (check `.gitignore` and run `git status` before `git add`).
- Branch naming recommendation: `feat/<scope>`, `fix/<scope>`, `docs/<scope>`.
- PR Checklist:
  - [ ] No real API keys, tokens, or DB URIs introduced anywhere (including docs).
  - [ ] Backend `npm run build` passes with zero TypeScript errors.
  - [ ] Frontend `npm run lint` (`oxlint`) and `npm run build` pass.
  - [ ] Corresponding `.env.example` and `docs/` files updated if env vars, routes, or schemas changed.
