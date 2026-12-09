# Design System Specification (`Design.md`)

A reusable, production-ready **Dark Obsidian & Emerald/Teal Control-Center Design System** built with Tailwind CSS v4 and Lucide icons. You can drop this file into any web app, SaaS dashboard, mobile PWA, or companion mobile project to recreate the exact visual identity, layout architecture, and mobile touch ergonomics.

---

## 1. Visual Identity & Aesthetic Direction

- **Theme**: Deep Dark-First ("Obsidian Slate") with high-clarity **Emerald → Teal** accents.
- **Personality**: Calm, precision-engineered, trustworthy, and telemetry-focused — designed for dashboards, monitoring hubs, productivity apps, admin consoles, and mobile-first utilities.
- **Visual Signature**:
  - Layered slate surfaces (`#020617` canvas → `#0F172A` cards → `#1E293B` elevated controls) separated by crisp `1px` borders (`#1E293B` / `#334155`) instead of heavy drop shadows.
  - Saturated **Emerald/Teal** reserved strictly for primary CTAs, active navigation states, and live health indicators.
  - Tinted translucent semantic fills (`bg-{color}-500/10` + `border-{color}-500/30`) for alerts, status pills, and secondary action tiles.
  - Monospace `tabular-nums` typography for every counter, timer, percentage, coordinate, and code.

---

## 2. Color System & Semantic Tokens

### 2.1 Surface & Neutral Palette (Slate)

| Token | Hex | Tailwind Class | Usage |
| --- | --- | --- | --- |
| **Canvas (Base)** | `#020617` | `bg-slate-950` | App root background, code blocks, inset wells, modal backdrops (`bg-slate-950/85`) |
| **Surface (Card)** | `#0F172A` | `bg-slate-900` | Primary cards, navbar (`bg-slate-900/95`), modals, bottom tab bar |
| **Surface Elevated** | `#1E293B` | `bg-slate-800` | Active tabs, secondary buttons, input fills, nested list items (`bg-slate-800/60`) |
| **Surface Hover** | `#334155` | `bg-slate-700` | Hover states on slate buttons, active pills, secondary borders |
| **Border Subtle** | `#1E293B` | `border-slate-800` | Card edges, section dividers, sticky headers/footers |
| **Border Interactive** | `#334155` | `border-slate-700` | Inputs, outline buttons, interactive tiles |

### 2.2 Text Hierarchy

| Role | Hex | Tailwind Class | Usage |
| --- | --- | --- | --- |
| **Primary Text** | `#FFFFFF` / `#F1F5F9` | `text-white` / `text-slate-100` | Headings, KPI values, active labels |
| **Secondary Text** | `#CBD5E1` | `text-slate-300` | Body copy, form labels, secondary button text |
| **Muted / Metadata** | `#94A3B8` | `text-slate-400` | Descriptions, timestamps, inactive tabs, helper text |
| **Subtle / Disabled** | `#64748B` | `text-slate-500` | Placeholders, section micro-headers, separators |

### 2.3 Brand & Semantic Accents

| Semantic Role | Primary Hex | Tailwind Gradient / Accent | Soft Tinted Surface Pattern |
| --- | --- | --- | --- |
| **Brand Primary** | `#10B981` → `#2DD4BF` | `bg-gradient-to-r from-emerald-500 to-teal-400` (with `text-slate-950`) | `bg-teal-500/10 text-teal-300 border-teal-500/25` |
| **Interactive Highlight** | `#14B8A6` / `#2DD4BF` | `bg-teal-500 hover:bg-teal-400 text-slate-950` | `ring-teal-400` / `focus:border-teal-500` |
| **Success / Online** | `#34D399` | `text-emerald-400` / `bg-emerald-500` | `bg-emerald-500/10 text-emerald-400 border-emerald-500/25` |
| **Warning / Paused** | `#F59E0B` | `text-amber-400` / `bg-amber-500 text-slate-950` | `bg-amber-500/15 text-amber-300 border-amber-500/35` |
| **Danger / Critical** | `#F43F5E` | `text-rose-400` / `bg-rose-500 text-slate-950` | `bg-rose-500/15 text-rose-300 border-rose-500/35` |
| **Locked / Focus Mode** | `#6366F1` | `text-indigo-400` / `bg-indigo-600 text-white` | `bg-indigo-500/15 text-indigo-300 border-indigo-500/35` |
| **Info / Sync** | `#38BDF8` | `text-sky-400` | `bg-sky-500/10 text-sky-200 border-sky-500/25` |

### 2.4 Reusable CSS Custom Properties (Optional for Non-Tailwind Projects)

```css
:root {
  --bg-canvas: #020617;
  --bg-surface: #0f172a;
  --bg-elevated: #1e293b;
  --bg-hover: #334155;
  --border-subtle: #1e293b;
  --border-strong: #334155;

  --text-primary: #f8fafc;
  --text-secondary: #cbd5e1;
  --text-muted: #94a3b8;

  --accent-emerald: #10b981;
  --accent-teal: #14b8a6;
  --accent-teal-bright: #2dd4bf;
  --semantic-amber: #f59e0b;
  --semantic-rose: #f43f5e;
  --semantic-indigo: #6366f1;
  --semantic-sky: #38bdf8;
}
```

### 2.5 Android Jetpack Compose Parity (`MaterialTheme`)

```kotlin
darkColorScheme(
    primary = Color(0xFF14B8A6),
    background = Color(0xFF020617),
    surface = Color(0xFF0F172A),
    surfaceVariant = Color(0xFF1E293B),
    onPrimary = Color(0xFF020617),
    onBackground = Color(0xFFF8FAFC),
    onSurface = Color(0xFFF8FAFC),
    error = Color(0xFFE11D48)
)
```

---

## 3. Typography & Numeric Precision

- **Primary Font**: System UI Sans (`font-sans`, crisp native rendering on macOS, Windows, iOS, and Android).
- **Technical / Data Font**: Monospace (`font-mono tabular-nums`) for numbers, percentages, timers, PINs, latency, coordinates, and code blocks.
- **Selection Highlight**: `selection:bg-teal-500 selection:text-slate-950`.

### Type Scale

| Element | Classes | Notes |
| --- | --- | --- |
| **Hero / Empty State Title** | `text-2xl sm:text-3xl font-extrabold text-white tracking-tight` | Centered onboarding or page hero |
| **Page / Profile Title** | `text-xl sm:text-2xl font-bold text-white tracking-tight` | Primary section hero |
| **Section Heading** | `text-base sm:text-lg font-bold text-white` | Card group or panel headers |
| **Card Title** | `text-sm sm:text-base font-bold text-white` | Individual widget headers |
| **KPI Metric Value** | `text-3xl font-extrabold text-white font-mono tabular-nums` | Primary stat numbers |
| **Body Copy** | `text-xs sm:text-sm text-slate-300 leading-relaxed` | Descriptions and alerts |
| **Secondary / Helper** | `text-xs text-slate-400 leading-relaxed` | Subtitles and footnotes |
| **Uppercase Category Label** | `text-[11px] font-semibold text-slate-400 uppercase tracking-wider` | Card eyebrow labels |
| **Status Pill / Micro Label** | `text-[10px] font-bold uppercase` | Compact badges |
| **Mobile Input Text** | `text-base sm:text-sm` | **16px on mobile** prevents iOS Safari auto-zoom on focus |

---

## 4. Spacing, Border Radius & Elevation

### Border Radius Hierarchy
- **Modals & Bottom Sheets**: `rounded-t-3xl sm:rounded-3xl` (`24px`)
- **Primary Cards & Navigation Bars**: `rounded-2xl` (`16px`)
- **Buttons, Inputs, Icon Tiles & Nested Items**: `rounded-xl` (`12px`)
- **Compact Chips / Inline Code / Mini Controls**: `rounded-lg` (`8px`)
- **Status Pills & Live Indicator Dots**: `rounded-full`

### Spacing & Container Rhythm
- **Page Max Width**: `max-w-7xl w-full mx-auto`
- **Horizontal Page Padding**: `px-3 sm:px-6 lg:px-8`
- **Vertical Section Spacing**: `space-y-5 sm:space-y-6`
- **Card Padding**: `p-4 sm:p-5` (standard cards) or `p-4 sm:p-6` (hero / major console panels)
- **Grid Gutters**: `gap-4 sm:gap-6` for main grids; `gap-2.5` or `gap-3` for button groups and mini-tiles

### Elevation & Glassmorphism
- **Sticky Bars & Floating Menus**: `bg-slate-900/95 backdrop-blur-md border-slate-800 shadow-xl`
- **Modal Backdrop**: `bg-slate-950/85 backdrop-blur-md`
- **Subtle Hero Glow**: Decorative ambient radial wash inside hero cards (`absolute top-0 right-0 w-96 h-96 bg-emerald-500/5 rounded-full blur-3xl pointer-events-none`)
- **Primary CTA Glow**: `shadow-lg shadow-teal-500/20`

---

## 5. Layout Architecture (Desktop + Mobile)

### Desktop Shell (`>= 768px`)
1. **Sticky Top Header (`h-16`)**:
   - Left: Brand icon badge (`w-10 h-10 rounded-xl bg-gradient-to-tr from-emerald-500 to-teal-400`) + Brand name + subtle role badge.
   - Center: Context / profile switcher pill bar (`bg-slate-800/80 p-1 rounded-xl border border-slate-700/60`).
   - Right: Primary gradient CTA + 1–2 secondary slate icon-label actions.
2. **Horizontal Tab Navigation Bar**:
   - Rounded container (`bg-slate-900 border border-slate-800 rounded-2xl p-1.5`) with scrollable tabs (`no-scrollbar`) and an active pill (`bg-slate-800 text-white ring-1 ring-slate-700 font-semibold`).
3. **Content Grids**:
   - 3-column stat overview (`grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6`).
   - 12-column asymmetric split for action consoles (`grid-cols-1 lg:grid-cols-12`, e.g., `lg:col-span-7` controls + `lg:col-span-5` live feed/queue).

### Mobile Shell (`< 768px`, `375px–430px` Optimized)
1. **Compact Sticky Top Header (`h-14`)**:
   - Strictly keeps sticky top chrome well below **15% of viewport height**.
   - Brand mark on left; compact CTA + icon-only utility buttons (`min-h-[40px] min-w-[40px]`) on right.
2. **Non-Sticky Context Switcher Strip**:
   - Placed immediately below `<header>` (scrolls naturally with page content) as a horizontal `overflow-x-auto no-scrollbar` chip strip.
3. **Fixed Bottom Tab Bar (`md:hidden fixed bottom-0 inset-x-0 z-40 pb-safe`)**:
   - `grid-cols-5` thumb-zone navigation with `min-h-[56px]` buttons: 4 top-level destinations + 1 **More** trigger.
   - Active tab uses `text-teal-400 font-semibold`; optional 8px dot indicator for pending badges.
4. **"More" Bottom Sheet Drawer**:
   - Slides up from bottom (`rounded-t-3xl bg-slate-900 border-t border-slate-800 pb-safe`) with `min-h-[48px]` full-width rows and trailing chevrons.
5. **Bottom Content Clearance**:
   - Main container uses `pb-28 md:pb-12` so fixed bottom navigation and floating quick-action triggers never cover content.

---

## 6. Component Patterns (Copy-Paste Recipes)

### 6.1 Buttons
- **Primary Gradient CTA**:
  ```html
  <button class="min-h-[44px] px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 hover:from-emerald-400 hover:to-teal-300 disabled:opacity-50 text-slate-950 font-bold text-xs sm:text-sm shadow-lg shadow-teal-500/20 flex items-center justify-center gap-2 transition-all whitespace-nowrap">
    Primary Action
  </button>
  ```
- **Primary Solid Accent**:
  ```html
  <button class="min-h-[44px] px-4 py-2 rounded-xl bg-teal-500 hover:bg-teal-400 disabled:opacity-50 text-slate-950 font-bold text-xs inline-flex items-center justify-center gap-2 transition-colors">
    Confirm
  </button>
  ```
- **Secondary Slate Button**:
  ```html
  <button class="min-h-[44px] px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-200 hover:text-white border border-slate-700 font-semibold text-xs inline-flex items-center justify-center gap-2 transition-colors">
    Secondary Action
  </button>
  ```
- **Tinted Semantic Action Tile** (e.g., Lock / Pause / Critical):
  ```html
  <button class="min-h-[48px] px-4 py-3 rounded-xl bg-rose-500/15 hover:bg-rose-500/20 border border-rose-500/40 text-rose-200 text-left flex items-center justify-between gap-3 transition-colors">
    <div>
      <div class="text-sm font-bold text-white">Action Title</div>
      <div class="text-xs text-slate-300 mt-0.5">Short helper description</div>
    </div>
  </button>
  ```
- **Two-Tap Inline Destructive Confirmation** (never use `window.confirm`):
  - First tap turns button into solid `bg-rose-500 text-slate-950 font-bold` ("Tap Again to Confirm") with a `4000ms` auto-reset timer; second tap executes the destructive action.

### 6.2 Standard Card & Stat Card
```html
<div class="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
  <div class="flex items-center justify-between">
    <span class="text-xs font-medium text-slate-400 uppercase tracking-wider">Metric Label</span>
    <span class="text-xs font-mono tabular-nums font-bold text-teal-400">78%</span>
  </div>
  <div class="text-3xl font-extrabold text-white font-mono tabular-nums">2h 15m</div>
  <div class="w-full bg-slate-800 h-2.5 rounded-full overflow-hidden">
    <div class="bg-gradient-to-r from-teal-500 via-emerald-400 to-indigo-500 h-full rounded-full transition-all duration-500" style="width: 78%"></div>
  </div>
</div>
```

### 6.3 Inline Unboxed Metadata Strip
Avoid piling excessive pill badges on a single line. Use clean muted inline metadata separated by middots (`·`):
```html
<div class="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-400">
  <span class="text-emerald-400 font-medium">Online</span>
  <span aria-hidden="true">·</span>
  <span>Device Model</span>
  <span aria-hidden="true">·</span>
  <span class="font-mono tabular-nums">Battery 84%</span>
</div>
```

### 6.4 Responsive Modal (Mobile Bottom Sheet → Desktop Centered Dialog)
```html
<div class="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4">
  <div class="bg-slate-900 border-t sm:border border-slate-800 rounded-t-3xl sm:rounded-3xl max-w-lg w-full max-h-[92dvh] flex flex-col shadow-2xl overflow-hidden">
    <!-- Header -->
    <div class="p-4 sm:p-5 border-b border-slate-800 flex items-center justify-between">
      <h2 class="text-base sm:text-lg font-bold text-white">Modal Title</h2>
      <button class="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:text-white hover:bg-slate-800">
        ✕
      </button>
    </div>
    <!-- Scrollable Body -->
    <div class="p-4 sm:p-5 overflow-y-auto space-y-4">...</div>
    <!-- Sticky Footer -->
    <div class="p-4 pb-safe border-t border-slate-800 bg-slate-950 flex flex-col-reverse sm:flex-row justify-end gap-2">...</div>
  </div>
</div>
```

### 6.5 Actionable Toast Notification (with Undo)
- Position: `fixed top-16 inset-x-3 sm:inset-x-auto sm:top-20 sm:right-6 z-50 sm:max-w-md`
- Surface: `bg-slate-900/95 backdrop-blur-md rounded-2xl shadow-2xl border` (border colored by tone: `border-emerald-500/50`, `border-amber-500/50`, or `border-teal-500/40`).
- Supports an inline `Undo` button (`bg-amber-500/15 text-amber-300 border border-amber-500/35`) and dismiss `X` button.

### 6.6 Floating Expandable Quick Actions Menu
- Positioned at `fixed bottom-20 md:bottom-4 left-3 md:left-4 z-40` so it clears the mobile bottom tab bar while sitting cleanly at bottom-left on desktop.
- Popover width constrained to `w-[calc(100vw-1.5rem)] max-w-xs sm:w-80` so it never overflows `375px` viewports.
- Dismisses on outside click or `Escape` key.

### 6.7 Empty / Onboarding State
- Centered `max-w-3xl mx-auto py-12 px-4 text-center space-y-8`.
- Hero app emblem (`w-20 h-20 rounded-3xl bg-gradient-to-tr from-emerald-500 to-teal-400 shadow-xl shadow-teal-500/20`).
- Full-width stacked CTAs on mobile (`w-full sm:w-auto`), horizontal row on desktop.
- 3-column numbered step cards (`bg-slate-900/80 border border-slate-800 p-4 rounded-2xl`) explaining the 1–2–3 onboarding flow.

### 6.8 Code Viewer & File Explorer
- **Mobile (`< lg`)**: Compact native `<select>` dropdown (`min-h-[44px] text-base font-mono text-teal-300`) directly above the `<pre>` viewer so users do not scroll past long file trees.
- **Desktop (`>= lg`)**: 4-column scrollable file tree sidebar + 8-column monospace code viewer (`bg-slate-950 text-[11px] font-mono text-emerald-300`).

---

## 7. Mobile, Touch & Accessibility Checklist

- **Viewport Meta**: `<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />` and `<meta name="theme-color" content="#020617" />`.
- **Touch Targets**: Every interactive button, tab, close icon, and menu item uses `min-h-[44px]` (`min-w-[44px]` for icon buttons).
- **No iOS Safari Input Zoom**: Every `<input>`, `<select>`, and `<textarea>` uses `text-base sm:text-sm` (`16px` on mobile).
- **Zero Horizontal Overflow**: `html, body { overflow-x: hidden; }` and horizontal scrollers stay isolated inside their own `overflow-x-auto no-scrollbar` containers.
- **Safe Area Support**: `.pb-safe { padding-bottom: env(safe-area-inset-bottom, 0px); }` on fixed bottom bars and bottom-sheet modal footers.
- **Focus Visibility**: All interactive controls support keyboard navigation with `focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400`.
- **Reduced Motion**: Transitions respect `motion-reduce:transition-none`.
- **No Native Browser Popups**: Avoid `window.alert`, `window.confirm`, and `window.prompt`; use inline two-tap confirmations, modals, or toasts instead.

---

## 8. Iconography & Motion

- **Icon Library**: `lucide-react` with crisp `1.75–2px` stroke weight (`w-4 h-4` in buttons/inline rows, `w-5 h-5` in nav/icon tiles, `w-6 h-6` in brand marks).
- **Timing**: Snappy UI micro-transitions `duration-150 ease-[cubic-bezier(0.16,1,0.3,1)]` for popovers/buttons, `duration-500` for progress bars, and `active:scale-[0.98]` tactile press feedback on floating triggers.
- **Live Indicators**: Small `w-2 h-2 rounded-full` status dots with `animate-pulse` reserved exclusively for real active/critical states (never decorative blinking).

---

## 9. Base Starter Files

### `index.html` Head Tags
```html
<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
<meta name="theme-color" content="#020617" />
```

### `src/index.css` (Tailwind CSS v4)
```css
@import "tailwindcss";

@layer base {
  html,
  body {
    overflow-x: hidden;
    -webkit-tap-highlight-color: transparent;
    background-color: #020617;
  }
}

.pb-safe {
  padding-bottom: env(safe-area-inset-bottom, 0px);
}

.no-scrollbar {
  -ms-overflow-style: none;
  scrollbar-width: none;
}

.no-scrollbar::-webkit-scrollbar {
  display: none;
}
```

---

## 10. How to Reuse This Design in Any New Project

Copy `Design.md` into your new repository and instruct your developer or AI assistant:

> "Follow `Design.md` strictly as the design system for this project: use the Obsidian Slate (`#020617` / `#0F172A` / `#1E293B`) surface hierarchy, Emerald-to-Teal primary accents, `font-mono tabular-nums` for telemetry/metrics, desktop sticky topbar + segmented tabs, mobile compact topbar + 5-slot bottom navigation bar + More bottom-sheet drawer, bottom-sheet modals (`rounded-t-3xl sm:rounded-3xl`), `>= 44px` touch targets, `16px` mobile inputs, and Lucide icons."
