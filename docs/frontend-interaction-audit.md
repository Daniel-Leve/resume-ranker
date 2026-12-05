# Frontend interaction audit (F0)

Status definitions: **functional in source** means a handler and aligned client call exist locally, not that the deployed API was exercised. **blocked** is confirmed unavailable at the configured `/dev` API. **unverified** needs an authorized browser/session test. No UI was changed in this audit.

## Candidate experience

| Screen / interaction | Implementation | Status and issue |
|---|---|---|
| Marketplace search, retry, job links, Apply buttons | `marketplaceApi.getPublicJobs(q)` → `GET /jobs` | **Blocked**: current stage returns 403 Missing Authentication Token; source route exists but template omits it. Empty/error presentation is correct, but a failed request must not look like an empty marketplace. |
| Job detail, Back, Apply, Share | `GET /jobs/{id}`; navigation; Web Share/clipboard | Detail route is **deployed** for its 404 behavior; full authorized content unverified. UI displays tenant/location/benefit-style claims not guaranteed by public response. Share fallback is browser-dependent. |
| Candidate signup, email confirm/resend, password reset | direct Cognito SignUp/Confirm/Forgot flows | Cognito client supports password auth; **unverified** end-to-end. No token refresh and no server-side candidate role claim. |
| Candidate login/logout / protected routes | direct Cognito `USER_PASSWORD_AUTH`; local storage route guard | **Partly functional**. Route guard checks only locally stored token, not a verified application role. Do not treat this as authorization. |
| Apply form, PDF chooser, submit | public POST then direct presigned S3 PUT | **Partly functional/unverified**. Handler accepts name; UI's email is not part of the actual request contract. Submission is not linked to logged-in candidate identity. Ensure post-upload lifecycle feedback is clear. |
| Copy application access token / completion navigation | clipboard + routes | **Unverified**; token is needed for feedback but is not securely persisted/retrievable. Candidate dashboard is not a valid substitute. |
| Track form, Refresh, Feedback link | public status endpoint; route navigation | **Unverified**. Status uses opaque application id only; browser URL/history can expose identifiers. |
| Candidate dashboard retry / Browse / Track / View feedback | `GET /candidate/applications` | **Blocked**: stage returns 403. Code defaults `data=[]`, so metric cards calculate zeros when the query errors: misleading. |
| Candidate feedback token form, retry, nav | feedback GET with optional query token | **Partly functional/unverified**. The client sends candidate Cognito JWT, but handler accepts candidate access token (or recruiter JWT); URL query token is required in current design and leaks via history/referrer risk. Feedback route is not candidate guarded. |

## Recruiter experience

| Screen / interaction | Implementation | Status and issue |
|---|---|---|
| Login/logout, portal navigation | Cognito direct auth, local route guard | **Partly functional/unverified**. A user can label the same identity “recruiter” locally; tenant membership on protected APIs is the actual protection. |
| Dashboard refresh, job links, New job | client-side aggregation from `getJobs`; navigation | **Unverified**. No dedicated metrics endpoint; job lifecycle counts may be incomplete/misleading. |
| Jobs search/filter, rubric/candidates links | local filter + navigation | Local filtering **functional** once jobs load; data load unverified. Search has no server pagination. |
| Archive job | DELETE job, mutation invalidation | **Functional in source**, ADMIN required; confirmation/error behavior exists but needs authorized test. |
| New job cancel/submit | POST tenant job; navigate rubric | **Functional in source**, ADMIN. Tenant resolver may silently create a tenant, which is unacceptable behavior. |
| Rubric generate / approve / refresh / pipeline navigation | rubric endpoints | **Functional in source**, subject to recruiter auth. Verify generation status, errors and criteria rendering with a non-production fixture. |
| Candidate pipeline refresh, change shortlist count, Run screening | job/applications/status plus POST screening | **Functional in source**, ADMIN for run. No polling/run-history surface; it fabricates score/rank fallbacks from decision/order. |
| Candidate report / resume open / back | report endpoint and resume-URL endpoint | Report is source-aligned. Resume endpoint is **blocked by deployment** (handler-only route); opened URLs need expiry/error UX. |
| Review queue, details, reject/promote dialog/action | review queue endpoints | **Functional in source**, action is ADMIN. Dialog provides notes/disabled state; needs role/error/browser verification. |
| Team refresh, copy own subject, add/remove member dialog | profile/members endpoints | **Partly functional**. Adding requires manually entering a Cognito `user_sub`, exposing an internal identifier and offering no invitation/user lookup. Remove action needs strong sole-admin/error verification. |

## Shared layout and route findings

| Element | Finding |
|---|---|
| Candidate/recruiter navigation and sign-out | Links and handlers are present; target routes exist. Verify mobile menu and focus behavior in F6. |
| Recruiter “View marketplace” opens a new tab | Navigation-only, no API; functional but context loss is intentional and should be reviewed in UX rebuild. |
| Route protection | Candidate dashboard/apply and recruiter workspace use client route guards. Candidate feedback is not guarded. Client guards are UX gates only; tenant authorization correctly belongs in the backend. |
| Loading/error/empty states | Most queries provide loading/error/retry components. Main defect is deriving dashboard zero metrics from `[]` on query error. |
| Forms/buttons not backed by an endpoint | No silent no-op buttons found in the audited feature pages. The material failures are calls to undeployed routes, wrong ownership semantics, and display values invented from fallbacks. |

## Visual and accessibility findings

- `RecruiterLayout` forces slate/dark workspace colors while many pages and cards use light surfaces and dark text. This produces the reported mixed theme, including low-contrast dark headings against dark parent areas.
- Candidate and recruiter layouts use different visual languages; `dark:` utilities are present without a coherent dark-mode class/state. Establish one light workspace theme with a dark navy sidebar rather than trying to repair isolated classes.
- Main containers commonly stop at `max-w-6xl`, causing unused desktop space; tables and candidate/report screens need responsive two-column or full-width workspace rules.
- Team Settings presents raw Cognito subject IDs as the primary collaboration mechanism. Replace that workflow with a secure invitation/search contract, not cosmetic masking.
- Generic fallback data such as location, company name, score and rank should be removed unless it is explicitly returned by the appropriate API.
