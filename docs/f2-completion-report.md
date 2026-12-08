# F2 completion report — design system and application shells

## Scope

F2 updated frontend presentation code only. It did not change API contracts,
authentication semantics, AWS resources, Cognito configuration, Lambda code,
S3, Secrets Manager, or the deployed stack. No SAM command was run.

## Defects confirmed before implementation

The prior recruiter shell applied a dark canvas to the whole workspace while
most page components assumed light cards and dark text, producing the reported
mixed/dark-on-dark appearance. Recruiter and candidate navigation used
different visual rules, forms had inconsistent rounded/gradient treatments,
and the recruiter dashboard still had a few fabricated display values (a
default shortlist capacity and a claimed service-health status).

## Design decisions

* Recruiter workspace: `#0F172A` navigation only; the content workspace is a
  light `#F8FAFC` surface.
* Primary actions use accessible indigo (`#4F46E5`); semantic status colours
  supplement, rather than replace, readable labels.
* Shared cards, buttons and inputs use restrained borders, moderate radii and
  visible focus rings.
* Desktop recruiter content can reach 1600px; tables retain horizontal scroll
  on narrow displays.
* Candidate pages use a distinct but brand-consistent light navigation shell.

Full token/component guidance is in `docs/frontend-design-system.md`.

## Delivered components and layouts

* Consolidated global semantic tokens and reduced-motion behaviour.
* Improved shared Button, Card and Input primitives.
* Rebuilt the recruiter shell with a navy desktop sidebar, responsive mobile
  drawer, route-aware breadcrumbs and only working destinations.
* Rebuilt candidate navigation with responsive mobile menu and only working
  browse/applications/authentication destinations.
* Redesigned recruiter sign-in as a responsive enterprise split layout and
  removed implementation-facing Cognito language.
* Improved candidate sign-in labels and added an accessible password visibility
  control.
* Added centralized backend-status presentation in `lib/status.ts`.

## Existing page treatment and data correctness

Existing pages continue to use their existing React Query/API integrations.
Global primitives and shells now give dashboard, jobs, pipeline, rubric,
review, team, marketplace and candidate pages consistent typography, surfaces,
responsive spacing, loading and empty-state presentation.

The recruiter dashboard no longer invents a shortlist capacity, a default job
status, a "recent" timestamp, or AI service-health state. Query failure now
displays unavailable values rather than zero-looking metrics. Jobs lists no
longer substitute a target count, lifecycle state or timestamp.

## Automated verification

| Command | Result |
| --- | --- |
| `npm run lint` | Passed (`tsc -b`) |
| `npm test -- --run` | Passed: 12 tests across 4 files |
| `npm run build` | Passed (TypeScript + Vite) |

Added focused status presentation tests covering actual lifecycle distinctions
and absent-value behaviour. No automated test made a live API request.

## Visual verification limitation and manual checklist

The local Vite preview could not be inspected: localhost socket access was
blocked in the execution environment and the available computer-use browser
helper failed to initialize. No screenshots are claimed.

Run `npm run dev` in `frontend/`, then inspect at 1440, 1024, 768 and 390px:

1. `/recruiter/login`: split layout desktop, single-column mobile, visible
   labels/focus, password visibility control.
2. `/recruiter/dashboard` and `/recruiter/jobs`: light canvas, navy sidebar,
   usable mobile drawer, no zero metrics after a failed request.
3. `/jobs`, `/candidate/login`, `/candidate/dashboard`: responsive portal nav,
   clear active state and no recruiter controls.
4. Job forms, rubric, pipeline, review and team pages: no clipped tables,
   adequate contrast, functional buttons/mutations and visible error/empty
   states.

## Changed files

* `frontend/src/index.css` — centralized tokens, layout utilities and
  accessibility defaults.
* `frontend/src/components/layout/*` — recruiter/candidate responsive shells.
* `frontend/src/components/ui/{button,card,input}.tsx` — shared control rules.
* `frontend/src/features/auth/RecruiterLoginPage.tsx` and
  `features/candidate-auth/index.tsx` — polished authentication presentation.
* `frontend/src/features/{recruiter-dashboard,jobs}/*` — removal of fabricated
  visible values.
* `frontend/src/lib/status.*` — centralized status labels plus tests.
* `docs/frontend-design-system.md` — F3–F5 implementation rules.

## Remaining F2 limitations and F3 readiness

F2 intentionally does not add a new dashboard aggregation endpoint, global
screening history, Phase 4 trigger/progress, or team invitations. It does not
add dead navigation or decorative controls for those missing capabilities.
The design system, responsive shells and status conventions are ready for F3
job-workspace and recruiter dashboard work.
