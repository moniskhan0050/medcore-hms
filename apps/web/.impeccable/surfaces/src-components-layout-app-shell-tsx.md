---
version: 1
slug: "src-components-layout-app-shell-tsx"
primary_target: "src/components/layout/app-shell.tsx"
related_targets: ["src/app/page.tsx","src/app/(auth)/layout.tsx","src/app/globals.css"]
---

# Surface brief: MedCore HMS web app (whole site)

Scope: every web surface: public landing `/` (Persuade), auth screens (Operate), role-aware staff dashboard and module pages (Operate), patient portal (Operate). Desktop primary, phone supported.

Audience and job: nine hospital roles do their own slice of the patient journey; a portfolio reviewer judges the craft. Constraints: no invented customers, testimonials, pricing or metrics; security behaviour untouched.

## Direction contract

THESIS: The category standard executed at Stripe / Linear / Vercel craft: one calm, light clinical workspace where every role's work reads at a glance. It refuses the incumbent's flat grid of identical icon-tile stat cards and teal-everything chrome.

OWN-WORLD: Cool slate-tinted white ground, white surfaces with 1px slate hairlines and a near-invisible shadow, one blue accent (#2563eb) for action, selection and focus only; state colours as tinted pills (green done, amber waiting, red failed/abnormal, slate neutral) with a leading dot. Inter with tight negative tracking on headings and tabular figures everywhere; 12px radius cards, 8px controls.

STORY: Staff see their own work first (today's queue, pending orders, money owed), understand status instantly, and act in one click. Visitors to `/` understand what MedCore does, see the real product, and sign in or try the demo.

FIRST VIEWPORT: Dashboard: white 248px sidebar with grouped nav (Clinical, Operations, Finance, Workspace), blue logomark, active item on blue-50; 64px top bar with ⌘K search, bell, user. Page title + date line, four KPI cards (label, 28px value, delta/hint line), then a 3:2 split: revenue line chart left, today's appointments table right. Landing: top nav, headline left with two CTAs, a live-looking product frame of the dashboard on the right.

FORM: canon, the category standard (user chose it over the roll); seed:966d1eb420c9dd13. Signature interaction: ⌘K global search palette; motion grammar: 150ms ease-out colour/opacity transitions, one staggered fade-up on page entry, nothing bouncy.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
