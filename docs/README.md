# MT Pocket — Developer Documentation Index

Welcome to the MT Pocket technical handbook. Start at step 1 below and follow in order when onboarding onto the project.

---

## Where Should a New Developer Start?

1. **[Project Overview](./PROJECT_OVERVIEW.md)** *(Read First)* — Understand what MT Pocket does, its peer-to-peer architecture, request lifecycle, external services, and folder layout.
2. **[Local Setup Guide](./LOCAL_SETUP.md)** — Install dependencies, configure `.env` files cleanly, start NestJS + Vite locally, and verify everything works.
3. **[Environment Variables Reference](./ENVIRONMENT_VARIABLES.md)** — Every `backend/.env` and `frontend/.env` variable explained with safe placeholders.
4. **[Firebase Setup & Phone Auth](./FIREBASE_SETUP.md)** — Configure Firebase Phone OTP, invisible reCAPTCHA, `localhost` vs `127.0.0.1` loopback handling, test numbers, and Google Cloud referrers.

---

## Architecture, Codebase & Integration Guides

| Guide | What It Covers |
|---|---|
| **[Backend Guide](./BACKEND_GUIDE.md)** | NestJS 11 modules, controllers, DTOs, Passport JWT strategies, RBAC guards, Socket.IO gateway, and module development workflow. |
| **[Frontend Guide](./FRONTEND_GUIDE.md)** | React 19 + Vite 8 structure, routes, `AuthContext`, `api.js`, Marketplace, Dashboard, Settings/Profile UX, Admin Dashboard, and code splitting. |
| **[Database Guide](./DATABASE_GUIDE.md)** | MongoDB Atlas connection, all 10 Mongoose collections, entity relationships, partial unique indexes, `2dsphere` `$geoWithin` queries, and migrations. |
| **[API Reference](./API_REFERENCE.md)** | Complete endpoint catalog across all NestJS controllers + Socket.IO `/chat` events with auth requirements and payload shapes. |
| **[Cloudinary Setup](./CLOUDINARY_SETUP.md)** | Public CDN media transforms (`f_auto,q_auto`) vs private `authenticated` KYC document + selfie streaming and cleanup. |
| **[Resend Email Setup](./RESEND_SETUP.md)** | OTP, KYC status, and Support ticket email templates, DNS domain verification, and local `EMAIL_PROVIDER=stub` testing. |

---

## Operations, Deployment & Contributing

| Guide | What It Covers |
|---|---|
| **[Deployment Guide](./DEPLOYMENT_GUIDE.md)** | Step-by-step release instructions for Vercel, Render, Cloudflare DNS/TLS/Cache Rules, and MongoDB Atlas production security. |
| **[Troubleshooting Guide](./TROUBLESHOOTING.md)** | Real codebase issues & solutions (`auth/captcha-check-failed`, `E11000`, CORS, Render cold starts, loopback IP, Jest/OneDrive). |
| **[Contributing Guide](./CONTRIBUTING.md)** | Coding conventions, build/lint/test commands, high-risk files not to break, and PR checklist. |
