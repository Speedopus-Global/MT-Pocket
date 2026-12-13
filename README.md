# MT Pocket

**Connecting Trust. Empowering Every Loan.**

MT Pocket is a full-stack peer-to-peer lending marketplace and verification platform built with **React + Vite**, **NestJS**, **MongoDB Atlas** (including `2dsphere` geospatial search), **Firebase Phone Authentication**, **Cloudinary**, and **Resend**. MT Pocket never holds or transfers funds—members verify their identity, post borrow requests or lender offers, negotiate via real-time Socket.IO chat, and transact directly.

---

## Documentation Hub

All architecture, setup, integration, API, deployment, and troubleshooting documentation lives in [`docs/`](./docs/README.md):

- **Getting Started:** [Project Overview](./docs/PROJECT_OVERVIEW.md) | [Local Setup Guide](./docs/LOCAL_SETUP.md) | [Environment Variables](./docs/ENVIRONMENT_VARIABLES.md)
- **Integrations:** [Firebase Phone Auth](./docs/FIREBASE_SETUP.md) | [Database (MongoDB Atlas)](./docs/DATABASE_GUIDE.md) | [Cloudinary Media](./docs/CLOUDINARY_SETUP.md) | [Resend Email](./docs/RESEND_SETUP.md)
- **Engineering Guides:** [Backend Guide (NestJS)](./docs/BACKEND_GUIDE.md) | [Frontend Guide (React/Vite)](./docs/FRONTEND_GUIDE.md) | [API Reference](./docs/API_REFERENCE.md)
- **Operations & Workflow:** [Deployment Guide](./docs/DEPLOYMENT_GUIDE.md) | [Troubleshooting](./docs/TROUBLESHOOTING.md) | [Contributing Guide](./docs/CONTRIBUTING.md)

---

## Quick Local Start

1. Copy placeholder environment templates:
   - `backend/.env.example` -> `backend/.env`
   - `frontend/.env.example` -> `frontend/.env`
2. Install dependencies & run both services:

```bash
# Terminal 1 — Backend (http://localhost:3000/api)
cd backend
npm install
npm run start:dev

# Terminal 2 — Frontend (http://localhost:5173)
cd frontend
npm install
npm run dev
```

For full MongoDB Atlas, Firebase Phone OTP test numbers, Cloudinary, and Resend stub setup, see **[docs/LOCAL_SETUP.md](./docs/LOCAL_SETUP.md)**.
