# Resend Transactional Email Guide

MT Pocket uses the **Resend HTTP API** (`https://api.resend.com/emails`) via native `fetch` in [backend/src/common/email/email.service.ts](../backend/src/common/email/email.service.ts)—no separate Resend npm SDK package is required.

---

## 1. Where Emails Are Sent in the Codebase

| Trigger | Caller | Subject Pattern | Purpose |
|---|---|---|---|
| **Email OTP (Signup / Login / Add Email)** | `AuthService` -> `EmailService.sendVerificationCode()` | `Verify your email for MT Pocket` | Sends 6-digit OTP valid for `10 minutes`. |
| **Forgot Password OTP** | `AuthService` -> `EmailService.sendPasswordResetCode()` | `Reset your password for MT Pocket` | Sends 6-digit reset OTP valid for `10 minutes`. |
| **KYC Lifecycle Notifications** | `VerificationService` -> `EmailService.sendMail()` using [kyc-emails.ts](../backend/src/verification/email-templates/kyc-emails.ts) | `KYC Document Received...`, `Your KYC Document Is Being Reviewed...`, `✅ Identity Verified...`, rejected/reupload variants | Informs user at every KYC state transition (`submitted`, `under_review`, `approved`, `rejected`, `reupload_required`). |
| **Support Tickets** | `SupportService.sendResendNotifications()` ([support.service.ts](../backend/src/support/support.service.ts)) | `[Support Ticket MTP-xxxxxx] ...` (to `SUPPORT_EMAIL`) & `[Ticket Received] MTP-xxxxxx` (to sender) | Dual non-blocking dispatch notifying admin compliance inbox and confirming ticket creation to sender. |

---

## 2. Required Environment Variables

| Variable | Example / Default | Purpose |
|---|---|---|
| `EMAIL_PROVIDER` | `resend` (prod) / `stub` (dev, default if unset) | Controls whether `EmailService.sendMail()` calls `api.resend.com` or prints to NestJS logs. |
| `RESEND_API_KEY` | `re_xxxxxxxxxxxxxxxxxxxxxxxx` | Bearer API key from Resend Dashboard -> API Keys. Never commit or log. |
| `EMAIL_FROM` | `notifications@mtpocket.in` (fallback: `onboarding@resend.dev`) | Verified sender address shown in user inboxes. |
| `SUPPORT_EMAIL` | `support@mtpocket.in` (fallback: `support@mtpocket.com`) | Used as `reply_to` on outgoing emails and recipient for admin new-ticket alerts. |

---

## 3. Resend Domain Verification & DNS Setup (Production)

Without a verified sending domain, Resend restricts `onboarding@resend.dev` to sending only to the Resend account owner's email address! For production delivery to all users:

1. Log into [Resend Dashboard](https://resend.com/) -> **Domains** -> **Add Domain** (e.g., `mtpocket.in` or a subdomain like `mail.mtpocket.in`).
2. Copy the DNS records provided by Resend (**SPF** `TXT`/`MX`, **DKIM** `TXT`, and optional **DMARC** `TXT`) into your **Cloudflare DNS** dashboard.
   - **Important:** Keep Resend DNS verification records (`DKIM`/`SPF`) as **DNS Only (grey cloud)** in Cloudflare, never proxied.
3. Click **Verify DNS Records** in Resend until status reads **Verified**.
4. Set `EMAIL_FROM=notifications@yourdomain.com` (matching your verified domain) and `EMAIL_PROVIDER=resend` in Render Environment Variables.

---

## 4. Safe Local Email Testing (`stub` Mode)

You do **not** need a live Resend API key or verified domain during local development:

1. In `backend/.env`, set:
   ```env
   EMAIL_PROVIDER=stub
   ```
   *(Note: whenever `EMAIL_PROVIDER === 'stub'`, `RESEND_API_KEY` is missing, or `NODE_ENV === 'test'`, `EmailService.sendMail()` automatically uses stub mode.)*
2. When triggering registration OTP, email verification, or password reset locally, inspect your `npm run start:dev` terminal:
   ```text
   WARN [EmailService] [EMAIL STUB] from: onboarding@resend.dev | replyTo: ... | to dev@example.com: [Verify your email for MT Pocket]
   LOG  [EmailService] [EMAIL STUB BODY] MT Pocket Verification Hello, Thank you for signing up ... 482910 ...
   ```
3. Copy the 6-digit OTP directly from the terminal log!

---

## 5. Webhooks & Debugging Delivery Failures

- **Webhooks:** Not implemented in this codebase (`no webhook endpoint receives Resend bounce/delivery events`). Delivery metrics and bounces must be viewed in **Resend Dashboard -> Emails / Logs**.
- **Debugging Failures:**
  - `Resend API failed (403) ... You can only send testing emails to your own email address`: `EMAIL_FROM` is still `onboarding@resend.dev` or your custom domain isn't verified yet in Resend.
  - Emails stuck in Spam or unverified `From` errors: check DKIM/SPF `TXT` records in Cloudflare and verify `EMAIL_FROM` domain matches your verified Resend domain.
  - OTP errors in `AuthService` while nothing reaches inbox: verify `EMAIL_PROVIDER` isn't left as `stub` in production!
