# Recruiter workspace data mapping (F3)

| Screen | API | Displayed data | Scope / unavailable behaviour |
| --- | --- | --- | --- |
| Jobs | `GET /tenants/{tenant_id}/jobs` | title, status, rubric state, shortlist target, created date | Fetched tenant job list only; missing fields say Not provided. |
| Job workspace | `GET /tenants/{tenant_id}/jobs/{job_id}` | title, description, lifecycle, shortlist target | Tenant-authorized job only. |
| Job overview | `GET /jobs/{job_id}/applications` | wrapper `total`, loaded-page indexing statuses | `total` is authoritative job total; indexed count is visibly page-scoped. |
| Rubric tab | `GET /jobs/{job_id}/rubric` | actual status and criteria | Missing rubric is Not generated, not a failure score. |
| Screening/review tabs | existing job-scoped routes | existing components/data | No organization-wide ranking/review aggregate is inferred. |

Application identity remains `application_id`; no candidate-name joins, rank values,
decisions or service-health claims are created by the workspace.
