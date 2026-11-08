# RecruitAI — AI Resume Screening SaaS Frontend

A production-quality React + TypeScript frontend for the AI Resume Screening platform. It provides two separate, securely isolated user experiences authenticating through **AWS Cognito**:

1. **Candidate Portal**: Job seekers register/sign in with AWS Cognito, browse verified openings across all tenants, submit PDF resumes directly to AWS S3, track real-time pipeline status, and receive evidence-grounded feedback.
2. **Recruiter Workspace**: Hiring managers and organization admins create job requisitions, generate & approve multi-criteria AI rubrics, trigger Voyage AI semantic reranking and evidence verification, inspect split-screen resume assessments, and triage borderline candidates in the human review queue.

---

## 🚀 Quick Start

### 1. Prerequisites
- **Node.js**: v18+ or v20+
- **npm**: v9+

### 2. Setup Environment Variables
An environment template is provided at `.env.example`. Create or verify `.env`:

```bash
cd frontend
cp .env.example .env
```

Your `.env` should contain the live API Gateway and Cognito configuration:

```ini
VITE_API_BASE_URL=https://vxbiq8rt27.execute-api.ap-south-1.amazonaws.com/dev
VITE_COGNITO_REGION=ap-south-1
VITE_COGNITO_USER_POOL_ID=ap-south-1_0jQ33OKwk
VITE_COGNITO_CLIENT_ID=7cu49634tijn7m70lhekvhuknj
```

> **Security Note:** These values are public configuration parameters (User Pool ID and App Client ID without client secret for SPA use). Secrets like Groq API keys, Voyage AI keys, and MongoDB URIs are managed strictly in AWS Secrets Manager on the backend.

### 3. Install & Start Development Server

```bash
cd frontend
npm install
npm run dev
```

The application runs locally at: **`http://localhost:5173`**

---

## 🔒 Authentication & Role Isolation Architecture

Both portals share the existing AWS Cognito User Pool (`ap-south-1_0jQ33OKwk`) while guaranteeing strict authorization isolation:

- **Local Storage Isolation**: Recruiter tokens are kept under `recruitai_recruiter_id_token` and candidate tokens under `recruitai_candidate_id_token`. Signing out of one session never pollutes or purges the other.
- **Header Injection**: Requests made from recruiter pages send the recruiter JWT, while candidate actions send the candidate JWT.
- **Zero Self-Escalation**: Candidate registration calls Cognito's standard `SignUp` flow and does not grant tenant memberships or administrative rights.
- **Server-Side Enforcement**: API Gateway Cognito Authorizers and Lambda handlers validate tenant memberships and application ownership independently of client route guards.

---

## 🗺️ Application Routes

### Candidate Portal
| Route | Description | Auth Guard |
| :--- | :--- | :--- |
| `/jobs` | Public Job Marketplace (search, filter, card view) | Public |
| `/jobs/:jobId` | Requisition details & requirements overview | Public |
| `/jobs/:jobId/apply` | PDF resume upload (presigned S3 upload) | Candidate |
| `/candidate/login` | Candidate email/password sign-in | Public |
| `/candidate/signup` | Candidate registration & verification code entry | Public |
| `/candidate/forgot-password` | Password recovery code & reset flow | Public |
| `/candidate/dashboard` | My Applications tracker & status overview | Candidate |
| `/candidate/feedback/:jobId/:applicationId` | Candidate feedback report (strengths, gaps, next steps) | Candidate / Token |
| `/track` | Public 4-stage pipeline progress stepper | Public |

### Recruiter Workspace
| Route | Description | Auth Guard |
| :--- | :--- | :--- |
| `/recruiter/login` | Recruiter tenant sign-in | Public |
| `/recruiter/dashboard` | Workspace overview KPIs, active jobs, pipeline stats | Recruiter |
| `/recruiter/jobs` | Job requisitions management table | Recruiter |
| `/recruiter/jobs/new` | Create new job requisition | Recruiter |
| `/recruiter/jobs/:jobId/rubric` | Phase 4 Rubric Studio (AI generation, criteria weights, lock) | Recruiter |
| `/recruiter/jobs/:jobId/candidates` | Candidate leaderboard & screening execution controls | Recruiter |
| `/recruiter/jobs/:jobId/candidates/:candidateId` | Split-screen resume viewer + evidence HR report | Recruiter |
| `/recruiter/jobs/:jobId/review-queue` | Focus triage queue with promote / confirm reject modals | Recruiter |
| `/recruiter/settings` | Team members management & last-admin safeguards | Recruiter |

---

## 🧪 Testing & Verification

### Run Frontend Unit Tests (Vitest)
```bash
cd frontend
npm test
```
*All 9 unit tests cover role isolation, token expiration handling, and API client auth injection.*

### Build Production Bundle
```bash
cd frontend
npm run build
```
*Runs TypeScript type checking (`tsc -b`) and Vite production bundler.*
