---
name: "FOCO ERP — Design System"
description: "Executive Arabic RTL ERP, Inventory & B2B Order Portal design system for FOCO for Food Industries (شركة فوكو للصناعات الغذائية)."
---

## Overview

The **FOCO ERP** design system is built for long-hour executive, accounting, and factory operations at **FOCO for Food Industries (شركة فوكو للصناعات الغذائية)**, a wafer biscuit manufacturer. It pairs a calm, non-glaring Cool Mist workspace (`#F6F7F9`) and crisp white data surfaces (`#FFFFFF`) with a grounded Matte Charcoal (`#141414`) navigation rail and disciplined **Foco Red** (`#C8102E`) reserved strictly for primary calls to action, active navigation indicators, and critical alerts. Every layout is strictly **Arabic RTL (`dir="rtl"`)** with clean English brand accents and tabular numeric alignment.

## Colors

The palette preserves the exact FOCO brand and operational semantic colors:

- **Foco Red (`#C8102E`)**: Primary brand accent, used sparingly for active states, primary CTAs, and critical out-of-stock highlights.
- **Matte Charcoal (`#141414`) & Secondary Header (`#1F2937`)**: Structural sidebar, primary typography, and high-contrast executive headers.
- **Cool Mist (`#F6F7F9`) & Crisp White (`#FFFFFF`)**: Main application canvas and elevated card/table surfaces for eye comfort during extended accounting sessions.
- **Subtle Slate Gray (`#E5E7EB`)**: Hairline structural dividers and table borders.
- **Semantic Status Colors**: Muted Emerald (`#107C41` on `#ECFDF5`) for In Stock / Incoming, Muted Amber (`#B45309` on `#FFFBEB`) for Low Stock / Warning, and Foco Red (`#C8102E` on `#FEF2F2`) for Out of Stock / Critical.

```yaml
colors:
  foco-red: "#C8102E"
  charcoal: "#141414"
  charcoal-secondary: "#1F2937"
  cool-mist: "#F6F7F9"
  pure-white: "#FFFFFF"
  slate-border: "#E5E7EB"
  success: "#107C41"
  on-success: "#FFFFFF"
  success-container: "#ECFDF5"
  on-success-container: "#00391A"
  warning: "#B45309"
  on-warning: "#FFFFFF"
  warning-container: "#FFFBEB"
  on-warning-container: "#532200"
  critical: "#C8102E"
  on-critical: "#FFFFFF"
  critical-container: "#FEF2F2"
  on-critical-container: "#680011"
  whatsapp: "#25D366"
  on-whatsapp: "#494949"
  light:
    primary: "#C8102E"
    on-primary: "#FFFFFF"
    primary-container: "#FFEDEB"
    on-primary-container: "#680011"
    secondary: "#141414"
    on-secondary: "#FFFFFF"
    secondary-container: "#F0F1F3"
    on-secondary-container: "#141414"
    surface: "#F6F7F9"
    surface-container-lowest: "#FFFFFF"
    surface-container-low: "#FBFCFE"
    surface-container: "#FFFFFF"
    surface-container-high: "#F0F1F3"
    on-surface: "#141414"
    on-surface-variant: "#444749"
    outline: "#E5E7EB"
    outline-variant: "#C5C7C8"
```

## Typography

Arabic interface copy uses **Cairo** (weights 400, 500, 600, 700, 800) for crisp legibility across dense tables and executive KPIs, paired with **Montserrat** and **Inter** (`tabular-nums`) for the **FOCO** brand wordmark, batch codes, and numeric metrics.

```yaml
typography:
  display-lg:
    fontFamily: "Cairo"
    fontSize: 36px
    fontWeight: 800
    lineHeight: 44px
    letterSpacing: -0.25px
  display-lg-mobile:
    fontFamily: "Cairo"
    fontSize: 28px
    fontWeight: 800
    lineHeight: 36px
    letterSpacing: 0px
  headline-lg:
    fontFamily: "Cairo"
    fontSize: 24px
    fontWeight: 700
    lineHeight: 32px
    letterSpacing: 0px
  headline-md:
    fontFamily: "Cairo"
    fontSize: 20px
    fontWeight: 700
    lineHeight: 28px
    letterSpacing: 0px
  title-lg:
    fontFamily: "Cairo"
    fontSize: 18px
    fontWeight: 700
    lineHeight: 26px
    letterSpacing: 0px
  title-md:
    fontFamily: "Cairo"
    fontSize: 16px
    fontWeight: 600
    lineHeight: 24px
    letterSpacing: 0px
  body-lg:
    fontFamily: "Cairo"
    fontSize: 15px
    fontWeight: 500
    lineHeight: 24px
    letterSpacing: 0px
  body-md:
    fontFamily: "Cairo"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 22px
    letterSpacing: 0px
  label-lg:
    fontFamily: "Cairo"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0px
  label-md:
    fontFamily: "Cairo"
    fontSize: 12px
    fontWeight: 600
    lineHeight: 16px
    letterSpacing: 0px
  label-sm:
    fontFamily: "Cairo"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 14px
    letterSpacing: 0px
  mono-metric:
    fontFamily: "Inter"
    fontSize: 24px
    fontWeight: 700
    lineHeight: 32px
    letterSpacing: -0.5px
  brand-wordmark:
    fontFamily: "Montserrat"
    fontSize: 22px
    fontWeight: 800
    lineHeight: 26px
    letterSpacing: 0.5px
```

## Layout & Spacing

The application uses a persistent **Right-Side Navigation Sidebar (RTL)** on desktop (`260px` width in `#141414`) that collapses into a slide-over drawer on mobile/tablet, paired with a sticky top header bar and a fluid main content grid (`max-w-[1440px]`, 8px base spacing scale).

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 16px
  gutter-lg: 24px
  gutter-xl: 32px
  section: 32px
  page-margin: 24px
```

## Elevation & Depth

Surfaces rely on crisp `1px` borders (`#E5E7EB`) on a Cool Mist (`#F6F7F9`) canvas, paired with ultra-subtle ambient shadows (`0 2px 8px rgba(0, 0, 0, 0.04)`) on cards and elevated modals. No heavy drop shadows or cluttered gradients.

## Shapes

Cards and data containers use `12px` (`md`) rounded corners; buttons, inputs, and badges use `8px` (`DEFAULT`); status pills and avatars use `9999px` (`full`).

```yaml
rounded:
  sm: 4px
  DEFAULT: 8px
  md: 12px
  lg: 16px
  full: 9999px
```

## Motion & Micro-interaction

Interactions are crisp and immediate (`150ms` ease-out for hover states and tab switches; `220ms` cubic-bezier for modal and drawer transitions). Hovering any product or raw material image smoothly reveals the **"تغيير الصورة" (Change Image)** overlay.

```yaml
motion:
  state-change:
    duration: 150ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 220ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  surface-exit:
    duration: 150ms
    delay: 0ms
    timingFunction: cubic-bezier(0.3, 0, 1, 1)
```

## Voice & Content Strategy

- **Language & Direction**: Strictly Arabic (`dir="rtl"`) with clear industrial/accounting terminology (`وارد`, `منصرف`, `طن`, `شكارة`, `كرتونة`, `بسكوت ويفر - غير محشي`) and English brand accents (`FOCO`).
- **Tone**: Executive, precise, calm, and action-oriented. Button labels name the exact action (`تسجيل وارد جديد`, `تسجيل منصرف للإنتاج`, `تقديم طلب شراء`, `تغيير الصورة`).
- **Numbers**: Use `tabular-nums` for all weights, quantities, dates, and batch numbers.

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Badge** → `@components/badge.html` — `badge-numeric`, `badge-dot`
- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Modal** → `@components/modal.html` — `modal-standard`, `modal-alert`, `modal-drawer`
- **Table** → `@components/table.html` — `table-standard`, `table-interactive`, `table-selectable`
