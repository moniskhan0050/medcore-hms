---
name: MedCore HMS
description: A calm, light clinical workspace where every hospital role reads its own work at a glance.
colors:
  primary: "#2563eb"
  primary-foreground: "#ffffff"
  accent-wash: "#eff6ff"
  accent-ink: "#1b48c5"
  slate-ground: "#f8fafc"
  surface: "#ffffff"
  ink: "#0f172a"
  muted-fill: "#f1f5f9"
  muted-ink: "#536379"
  hairline: "#e1e7ef"
  field-stroke: "#cbd5e2"
  success: "#157f3c"
  warning: "#b35309"
  destructive: "#c11f1f"
  chart-in-progress: "#f59e0b"
typography:
  display:
    fontFamily: "Inter, system-ui, sans-serif"
    fontSize: "56px"
    fontWeight: 500
    lineHeight: 1.05
    letterSpacing: "-0.03em"
    fontFeature: "'cv02', 'cv03', 'cv04', 'cv11'"
  headline:
    fontFamily: "Inter, system-ui, sans-serif"
    fontSize: "28px"
    fontWeight: 500
    lineHeight: 1.25
    letterSpacing: "-0.011em"
    fontFeature: "'cv02', 'cv03', 'cv04', 'cv11'"
  metric:
    fontFamily: "Inter, system-ui, sans-serif"
    fontSize: "28px"
    fontWeight: 500
    lineHeight: 1
    letterSpacing: "-0.011em"
    fontFeature: "'cv02', 'cv03', 'cv04', 'cv11', 'tnum'"
  title:
    fontFamily: "Inter, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 500
    lineHeight: 1.375
    fontFeature: "'cv02', 'cv03', 'cv04', 'cv11'"
  display-sm:
    fontFamily: "Inter, system-ui, sans-serif"
    fontSize: "40px"
    fontWeight: 500
    lineHeight: 1.05
    letterSpacing: "-0.03em"
  section:
    fontFamily: "Inter, system-ui, sans-serif"
    fontSize: "34px"
    fontWeight: 500
    lineHeight: 1.2
    letterSpacing: "-0.02em"
  lead:
    fontFamily: "Inter, system-ui, sans-serif"
    fontSize: "17px"
    fontWeight: 400
    lineHeight: 1.625
  reading:
    fontFamily: "Geist Mono, ui-monospace, monospace"
    fontSize: "13px"
    fontWeight: 400
    lineHeight: 1.375
    fontFeature: "'tnum'"
  micro:
    fontFamily: "Inter, system-ui, sans-serif"
    fontSize: "11px"
    fontWeight: 500
    lineHeight: 1
  body:
    fontFamily: "Inter, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.43
    fontFeature: "'cv02', 'cv03', 'cv04', 'cv11'"
  label:
    fontFamily: "Inter, system-ui, sans-serif"
    fontSize: "13px"
    fontWeight: 500
    lineHeight: 1.375
    fontFeature: "'cv02', 'cv03', 'cv04', 'cv11'"
  group-label:
    fontFamily: "Inter, system-ui, sans-serif"
    fontSize: "12px"
    fontWeight: 500
    lineHeight: 1.5
    fontFeature: "'cv02', 'cv03', 'cv04', 'cv11'"
rounded:
  sm: "6px"
  md: "8px"
  lg: "12px"
  xl: "16px"
  full: "9999px"
spacing:
  xs: "8px"
  sm: "12px"
  md: "16px"
  lg: "20px"
  xl: "24px"
  page: "32px"
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.primary-foreground}"
    typography: "{typography.label}"
    rounded: "{rounded.md}"
    padding: "0 14px"
    height: "36px"
  button-outline:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: "0 14px"
    height: "36px"
  button-outline-hover:
    backgroundColor: "{colors.muted-fill}"
  button-ghost:
    textColor: "{colors.muted-ink}"
    rounded: "{rounded.md}"
    padding: "0 14px"
    height: "36px"
  button-ghost-hover:
    backgroundColor: "{colors.muted-fill}"
    textColor: "{colors.ink}"
  card:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.lg}"
    padding: "20px"
  stat-card:
    backgroundColor: "{colors.surface}"
    typography: "{typography.metric}"
    rounded: "{rounded.lg}"
    padding: "20px"
  input:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: "8px 12px"
    height: "36px"
  nav-item:
    textColor: "{colors.muted-ink}"
    rounded: "{rounded.md}"
    padding: "0 10px"
    height: "32px"
  nav-item-active:
    backgroundColor: "{colors.accent-wash}"
    textColor: "{colors.accent-ink}"
  status-pill-confirmed:
    backgroundColor: "{colors.accent-wash}"
    textColor: "{colors.accent-ink}"
    rounded: "{rounded.full}"
    padding: "2px 8px"
  status-pill-success:
    textColor: "{colors.success}"
    rounded: "{rounded.full}"
    padding: "2px 8px"
  status-pill-warning:
    textColor: "{colors.warning}"
    rounded: "{rounded.full}"
    padding: "2px 8px"
  status-pill-destructive:
    textColor: "{colors.destructive}"
    rounded: "{rounded.full}"
    padding: "2px 8px"
  status-pill-neutral:
    backgroundColor: "{colors.muted-fill}"
    textColor: "{colors.muted-ink}"
    rounded: "{rounded.full}"
    padding: "2px 8px"
---

# Design System: MedCore HMS

## Overview

**Creative North Star: "The Quiet Ward Desk"**

MedCore is the category standard executed at full craft: the calm, light clinical SaaS workspace of Stripe Dashboard, Linear and Vercel, applied to a hospital. A cool slate-tinted ground carries white surfaces edged by 1px slate hairlines and a near-invisible shadow. One blue does all the pointing: action, selection, focus. Everything else is ink, slate and a small, strict vocabulary of state colours.

Density is that of an operations tool, not a marketing page. Cards hold KPIs, queues and charts. Rows are 48px, labels are 13px, and figures are tabular everywhere, so a receptionist, a lab technician or an accountant can read status and money at a glance and act in one click. Motion is short and functional: 150ms ease-out colour and opacity changes, and one fade-up when a page enters.

This system replaced an earlier teal-everything shadcn look and its flat grid of identical icon-tile stat cards. Convention is the commitment here; there is no novelty world.

**Key Characteristics:**
- Slate-tinted ground, white cards, 1px hairlines, shadows you barely see.
- One blue accent (#2563eb) reserved for action, selection and focus.
- State is a tinted pill with a leading dot and a label; it never relies on colour alone.
- Inter with tight negative tracking on headings and tabular figures in every table, time and metric.
- 12px cards, 8px controls, full-round pills.

## Colors

A cool, low-chroma slate palette with one saturated blue and four state colours that each carry a single meaning.

### Primary
- **Clinical Blue** (#2563eb): primary buttons, the active navigation icon, text links, focus rings, the caret, text selection (at 18%), the unread-notification dot, the logomark tile, the revenue line (the dashboard's one main chart) and the leading bar of a ranked list. Card actions, avatars and secondary data stay neutral. Its one sanctioned non-action use is the Confirmed appointment status pill and its share of the status bar.
- **Blue Wash** (#eff6ff): the active navigation row background and the Confirmed pill fill.
- **Deep Blue Ink** (#1b48c5): text on Blue Wash (active nav label, Confirmed pill label).

### Neutral
- **Slate Ground** (#f8fafc): the page background behind all cards.
- **Surface White** (#ffffff): cards, popovers, dialogs, the sidebar, inputs and outline buttons.
- **Ink** (#0f172a): headings, values and body copy.
- **Muted Fill** (#f1f5f9): hover rows, ghost-button hover, tab track, the search field at rest, neutral pills, the user avatar, ranked-list bar tracks.
- **Muted Ink** (#536379): secondary copy, table headers, axis ticks, inactive nav, icons at rest.
- **Hairline** (#e1e7ef): every card border, table row divider, sidebar and top-bar edge, chart gridline.
- **Field Stroke** (#cbd5e2): input and outline-button borders, and the scrollbar thumb.

### State
- **Success Green** (#157f3c): done, paid, approved, completed, normal.
- **Amber Warning** (#b35309): pending, in progress, processing, issued, sample collected, under review, expiring soon.
- **Destructive Red** (#c11f1f): cancelled, failed, rejected, abnormal, low stock, the unread-count badge.
- **Slate neutral** (Muted Ink on Muted Fill): no-show, draft, ordered, submitted.
- **In-Progress Amber** (#f59e0b): only the In Progress share of the status bar and its legend dot, so it separates from Pending in Amber Warning.

A dark token set exists in `globals.css` under `.dark`, but nothing in the shipped app switches to it. Treat it as unsupported until a theme switch ships.

### Named Rules
**The One Blue Rule.** Blue means "you can act here" or "this is selected/focused". The only status that may wear blue is Confirmed, because slate is already taken by No Show and the other neutral states.

**The Fixed Meaning Rule.** Green is done, amber is waiting, red is failed or abnormal, slate is neutral. A status pill and its chart slice always use the same colour.

**The Label Always Rule.** No state is shown by colour alone. Pills carry their label; abnormal values are written out, not just tinted.

## Typography

**Display Font:** Inter (via next/font, with system-ui, sans-serif)
**Body Font:** Inter
**Reading Font:** Geist Mono (via next/font), for readings only.

**Character:** One neutral grotesque, tuned, plus a mono for readings. Stylistic sets cv02, cv03, cv04 and cv11 are on globally (open digits, single-storey a) and every table, `<time>` and metric uses tabular figures so columns of rupees and times align. Hierarchy comes from size and colour, not weight: 400 and 500 only (600 is kept for the wordmark). Inter is a deliberate choice for the category standard.

### Hierarchy
- **Display** (500, 56px, 40px on phones, 1.05, -0.03em): the landing-page hero headline only. Landing section headings step down to 34px (30px on phones) at -0.02em.
- **Headline** (500, 28px, 1.25): the page title, which names the context ("Overview", "My health"), never a greeting, followed by a 14px muted date and context line.
- **Metric** (500, 28px, 1, tabular): the single figure in a KPI card. Only `alert` recolours it.
- **Title** (500, 15px, 1.375): card titles ("Today's appointments", "Revenue"). No negative tracking below 16px.
- **Body** (400, 14px, 1.43): table cells, row titles, navigation, descriptions. Landing paragraphs run at 17px, relaxed, max about 34rem.
- **Label** (400, 13px, Muted Ink): KPI labels and small actions; 12px muted text carries hints and row meta.
- **Reading** (Geist Mono 400, 13px, tabular): appointment times, row leads ("3 tests"), counts beside card titles, lab values with their units, ranked-list amounts and percentages, chart axis ticks.
- **Group Label** (500, 12px, Muted Ink, sentence case): only the sidebar group names (Clinical, Operations, Finance, Account) and the result groups in the search palette.

### Named Rules
**The Reading Rule.** A measurement or a time is set in Geist Mono, the way a lab printout sets it; names, labels and prose never are. A reading (value plus unit) never breaks across lines.

### Named Rules
**The Tabular Rule.** Every number that can sit next to another number (money, counts, times, dates) uses tabular figures.

**The Whole Rupee Rule.** Aggregates (KPIs, chart axes and totals) show whole rupees via `formatRupees`, and axes abbreviate to "₹12k". Exact bills and invoice lines keep paise via `formatCurrency`.

## Layout

The staff shell is a white sidebar (248px, collapsible to 68px, a 272px drawer below lg) beside a sticky 56px top bar carrying ⌘K/Ctrl K search, the notification bell and the user menu. The top bar is translucent white with a backdrop blur. Content sits in a column up to 1440px wide, padded 16px on phones and 32px from md.

Pages open with the headline and its context line, 28px of space, then a KPI grid, then content grids. KPI grids are 2-up below xl and 4-up at xl with 12px gaps (16px from sm). Content grids use a 5-column track at xl (a 3:2 split, chart left and queue right) with 24px gaps, and stack to one column below xl. Cards pad 20px.

### Named Rules
**The Min-Width Zero Rule.** Every grid puts `min-width: 0` on its children (`[&>*]:min-w-0`), so tables and truncated text never push the page wider than 390px.

**The Lone KPI Rule.** When a 2-up KPI grid has an odd card left over, that card spans both columns on phones.

## Elevation & Depth

The system is flat and uses hairlines. Depth comes from the white-on-slate contrast and 1px borders. Shadows are tinted with the ink hue (dark mode uses black) and stay almost invisible, except on floating layers.

### Shadow Vocabulary
- **Card** (`box-shadow: 0 1px 2px 0 hsl(222 47% 11% / 0.04), 0 1px 3px 0 hsl(222 47% 11% / 0.03)`): cards, inputs, outline buttons, the active tab.
- **Pop** (`box-shadow: 0 12px 32px -8px hsl(222 47% 11% / 0.16), 0 2px 6px -1px hsl(222 47% 11% / 0.06)`): dropdowns, the search palette, dialogs, chart tooltips, the open mobile drawer.
- **Frame** (`box-shadow: 0 40px 80px -24px hsl(222 47% 11% / 0.22), 0 12px 24px -12px hsl(222 47% 11% / 0.12)`): only the product preview frame on the landing page.

### Named Rules
**The Hairline First Rule.** A surface separates itself with its 1px border before it uses a shadow. Pop shadows are only for things that float above the page.

## Shapes

Corners are gently rounded and follow a single scale derived from a 12px base radius: cards and popovers 12px, dialogs and the product frame 16px, buttons, inputs, nav rows and menu items 8px, tab triggers 6px. Status pills, avatars, the notification badge, ranked-list bars and the status bar are fully round. The logomark is a blue 8px-radius tile with a white rounded cross. Borders are always 1px, all four sides, in Hairline or Field Stroke.

## Components

### Buttons
Quiet and precise, with a short press.
- **Shape:** gently rounded (8px); heights 36px default, 32px small, 44px large.
- **Primary:** Clinical Blue with white text, a faint inner top highlight and a 1px shadow; hover drops to 90% opacity of the fill.
- **Outline:** white with a Field Stroke border and the card shadow; hover fills Muted Fill.
- **Ghost:** Muted Ink text, no fill; hover fills Muted Fill and inks the text. Card actions are quiet 13px Muted Ink links with a trailing arrow that ink on hover; below 640px only the arrow shows, with an aria-label.
- **States:** 150ms ease-out transitions; press scales to 0.98; focus shows a 2px blue ring offset 2px; loading shows a spinner and disables the button.

### Status Pills
- **Style:** fully round, 12px medium label, a 6px leading dot in the current colour, a 10% tint of the state colour as fill, no border.
- **Mapping:** follows the Fixed Meaning Rule; Confirmed uses Blue Wash with Deep Blue Ink; unknown states fall back to an outlined white pill.

### Cards / Containers
- **Corner Style:** 12px.
- **Background:** Surface White on Slate Ground.
- **Shadow Strategy:** the Card shadow (see Elevation & Depth).
- **Border:** 1px Hairline on all sides; never a coloured side border.
- **Internal Padding:** 20px; the header has 16px of space below it.

### KPI Card
A number, nothing else: a 13px Muted Ink label, a 28px tabular figure, and a 12px muted line of context. No icons, sparklines or coloured chrome; only `alert` recolours the figure.

### Queue Card
A card whose header holds the title, the count as a quiet reading beside it, and a quiet card action. The body is a list of rows separated by `divide-y` hairlines under a top border, never nested bordered boxes. Each row (12px by 20px padding) has a fixed 72px reading lead (a time or count), a 14px medium title over a 12px muted meta line, and a trailing pill or value. Active items come first; cancelled and no-show rows sit under a muted "Cancelled or no-show" sub-label and are not counted. Abnormal lab values sort first, render in Destructive Red, and wrap instead of truncating.

### Charts
One main chart per dashboard: the revenue line, the largest data block, drawn in Clinical Blue on a muted hairline grid with mono ticks, gap-filled to a continuous daily axis. Everything else that shows data is smaller and different in kind: revenue by department is a ranked list with thin bars (the leader in Clinical Blue, the rest neutral) and amounts with percentages as readings; appointments by status is one stacked bar plus a legend list in the Fixed Meaning colours. Never a second chart of the same size beside the main one.

### Inputs / Fields
- **Style:** white, 1px Field Stroke, 8px radius, 36px tall, card shadow; selects use a custom slate chevron.
- **Hover:** border darkens toward Muted Ink.
- **Focus:** border turns Clinical Blue with a 3px blue ring at 15%.
- **Error / Disabled:** `aria-invalid` turns the border and ring red; disabled fields fill Muted Fill at 60% opacity.

### Tables
14px text with a Muted Fill header band (50%) and 12px muted header labels. Rows are separated by hairlines and take a 40% Muted Fill on hover. Cells pad 12px by 16px and use tabular figures.

### Navigation
- **Sidebar:** grouped under 12px sentence-case group labels (24px above, 8px below). Items are 32px tall with 2px between them, 14px Muted Ink (500 when active), with lucide icons at 16px and stroke 1.75. Hover fills Muted Fill and inks the text. Active items take Blue Wash with Deep Blue Ink and a Clinical Blue icon. Collapsed, groups become hairline dividers and labels become tooltips.
- **Mobile:** the sidebar becomes a drawer with the Pop shadow over a 30% ink scrim, opened from a menu button in the top bar.

### Global Search (signature)
A 36px search field filled with Muted Fill and showing a ⌘K or Ctrl K key hint; `/` also focuses it. On focus it turns white with the blue focus ring. Results open in a Pop-shadowed popover, grouped under Patients, Doctors and Medicines with 11px group labels; each row shows an icon, a medium title and right-aligned muted meta.

### Charts
Recharts draws only the main revenue chart: a transparent ground with horizontal Hairline gridlines, no axis lines, and 11px Geist Mono Muted Ink ticks. Dates read "4 Nov". The series is a 2px blue line over a 14%-to-0 blue wash, gap-filled with zeros (`fillDailySeries`). Tooltips are 10px-radius popovers with the Pop shadow and mono values. Secondary data is plain HTML (see Charts above): a ranked list with 6px bars and a single 8px stacked status bar.

## Do's and Don'ts

### Do:
- **Do** keep Clinical Blue (#2563eb) for action, selection and focus; the Confirmed pill is the only status allowed to use it.
- **Do** show every state as a tinted pill (10% fill) with a leading dot and its written label.
- **Do** use tabular figures for every number, whole rupees for aggregates (`formatRupees`), and paise for exact bills (`formatCurrency`).
- **Do** put `min-width: 0` on grid children, keep KPI grids 2-up below xl, and let a lone third KPI span both columns on phones.
- **Do** build lists inside cards as hairline-divided rows (Queue Card), and sort abnormal results first in Destructive Red, never truncated.
- **Do** fill categorical charts with one Clinical Blue, colour status charts with the state colours, and gap-fill daily series with zero.
- **Do** keep transitions to 150ms ease-out colour and opacity, with one 420ms fade-up on page entry; honour reduced motion.

### Don't:
- **Don't** put an eyebrow or kicker label above a heading, and don't use uppercase tracked labels anywhere; group labels are sentence case.
- **Don't** greet in a page title ("Good day, Ananya"); the title names the context.
- **Don't** add icons, sparklines or count pills to KPI cards or card headers.
- **Don't** give cards coloured side borders or icon-tile headers.
- **Don't** use emoji or unicode glyphs as icons; use lucide icons (stroke 1.75 in navigation).
- **Don't** use gradient text.
- **Don't** give bars in a categorical chart different hues.
- **Don't** nest bordered boxes inside a card.
- **Don't** convey status, abnormality or money state by colour alone.
