# RecruitAI frontend design system (F2)

## Identity and visual rules

RecruitAI is an evidence-driven recruitment platform. The interface uses a
light, information-dense workspace and a restrained navy recruiter navigation
surface. Indigo identifies primary actions; success, warning and error colours
communicate states alongside readable text and icons.

## Tokens

Tokens live in `frontend/src/index.css` and are consumed through Tailwind
semantic utilities: `background`, `foreground`, `card`, `muted`, `border`,
`primary`, `destructive` and `ring`. The workspace background is `#F8FAFC`,
the recruiter sidebar is `#0F172A`, and the primary action is `#4F46E5`.
Use semantic utilities, not scattered slate/indigo literals, for new work.

Typography is Inter/Plus Jakarta Sans system fallback, with 28–32px page titles,
18–22px section headings, 14px body copy and 12–13px supporting labels. Spacing
uses the Tailwind 4px scale; components use 8px/10px radii and subtle borders
before shadows.

## Components and layouts

Buttons have primary, outline, secondary, ghost, destructive and link variants.
Cards, inputs, badges, tables, dialogs, toasts, loading and empty states reuse
the same tokens. `workspace-page`, `page-title`, `page-description` and
`table-frame` are shared layout utilities.

Recruiter pages use the persistent navy sidebar on desktop and an accessible
mobile drawer. Candidate pages use a light responsive navigation bar and a
generous public content width. Data tables retain horizontal scrolling on small
screens instead of clipping content.

## Status and accessibility

`frontend/src/lib/status.ts` maps only actual backend values. Ingestion,
indexing, ranking, assessment, review and decisions must stay distinct. Missing
values render as **Not provided**, never a zero, rank, score or decision.

All controls retain native button/link/input semantics, visible focus rings,
labelled icon controls and disabled states. Motion is reduced for users with
`prefers-reduced-motion`.

## F3–F5 guidance

Use the recruiter shell for job and screening work; use candidate cards and
portal navigation for public/candidate flows. Add a visible action only when a
working API operation exists. Reuse shared states for loading, error, empty and
unavailable data. Never make a request failure appear as a zero statistic.
