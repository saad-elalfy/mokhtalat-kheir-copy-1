# UX/UI Principles & Screen Design Philosophy — Mokhtalat Kheir (`MKMS`)

> **Document Path:** `docs/ux-ui-principles.md`  
> **Primary Principle:** **`UX-01` — Simplicity & Task-Focused Experience** (*One Page, One Primary Goal*)  
> **Approval Status:** **Approved by Project Owner (`elfaunder@gmail.com`) — `2026-12-24`**  
> **Constitutional Reference:** [`.specify/memory/constitution.md`](../.specify/memory/constitution.md) (`v1.1.0`, **`P16`**) · [`docs/decision-log.md`](decision-log.md) (**`DEC-046`**)  
> **Scope Control:** **`SCOPE-01` Active** — Usability is a mandatory product requirement, not an optional visual enhancement, and must **not** add new MVP modules or complexity.  
> **Implementation Status:** **Active Binding UX Standard** *(originated in Phase 03; `ux-plan.md` approved via `DEC-048`)*

---

## 1. Core Philosophy (`UX-01`)

**One Page, One Primary Goal.**

Mokhtalat Kheir (`خير المختلط`) must be simple enough for **جروب الخير** team members to use from their mobile phones with **minimal or no prior training**. Every design decision balances field speed and clarity against financial integrity, privacy, and security.

---

## 2. Mandatory UX/UI Principles

1. **One clear primary objective per screen.**
2. **One primary action per task-focused screen.**
3. **Mobile-first responsive design** optimized for smartphone field usage before desktop enhancement.
4. **Arabic-first experience with consistent RTL (`dir="rtl"`) support.**
5. **Minimal cognitive load** — keep screens calm, focused, and free of clutter.
6. **Minimal required fields** — ask only for what is operationally necessary to complete the record.
7. **Progressive disclosure of optional information** — tuck optional metadata (notes, supplier, extra details) behind clean expandable controls when not immediately required.
8. **Smart defaults** for campaign, authenticated user, and current date where appropriate. *(Reminder: per `P03` / `NFR-004`, editable numeric fields are **never** initialized with `0`.)*
9. **Simple and predictable navigation** across daily workflows.
10. **Role-based interface visibility** — show users only relevant workflows and actions for their role and campaign *(backend/database enforcement remains authoritative per `P10`)*.
11. **Clear and understandable Arabic terminology** aligned with [`docs/glossary.md`](glossary.md) and **جروب الخير** legal status (`OQ-11`).
12. **Consistent interface components** and centralized provisionally approved design tokens (`OQ-12` — may be refined later; interim text logo per `OQ-13`).
13. **Clear states** for **success**, **error**, **loading**, and **empty** views.
14. **Error prevention before submission** — inline guidance, digit normalization (`٠-٩` → `0-9`), and duplicate-submission protection.
15. **Confirmation for sensitive or irreversible operations** (e.g., reversals, campaign closure, merges, rejection/dispute decisions).
16. **Accessible typography, color contrast, and touch targets** suited for mobile use.
17. **Avoid unnecessary dashboards, buttons, cards, menus, and visual distractions.**
18. **Preserve entered information when recoverable errors occur** (e.g., validation failure or temporary network issue).
19. **Never sacrifice financial integrity, privacy, or security for convenience.**

---

## 3. Screen Design Philosophy

Every future screen designed during Phase 04 (`/speckit.plan`) and later implementation must explicitly define:

- **Clearly defined purpose** (one primary objective).
- **Identified target user** (Administrator, Supervisor, and/or Team Member).
- **Clear primary action** where applicable.
- **Only the information necessary** to complete its purpose.
- **Secondary actions** displayed cleanly without competing with the primary action.
- **Optional details** progressively disclosed when needed.

**Additional Rules:**
- Avoid combining unrelated workflows into a single screen.
- Dashboard and reporting screens may support multiple related actions while maintaining a single clear primary purpose.

---

## 4. Initial Measurable Usability Targets

> **Verification Notice:** The targets below are **initial proposed usability targets for future testing with representative users**. **None of these targets have been tested or achieved yet** during Phase 03.

| Workflow / Criterion | Initial Target | Measurement Method (Future) |
| :--- | :--- | :--- |
| Simple cash donation recording | **≤ 15 seconds** | Timed usability test w/ representative field users |
| Simple expense recording | **≤ 30 seconds** | Timed usability test w/ representative field users |
| Access to primary daily workflows | **≤ 2 navigation interactions** from home screen | Task-flow walkthrough & usability test |
| Primary actions on task-focused screens | **1 primary action** per screen | Design review & UI verification |
| Training required for routine operations | **Minimal or none** | First-time representative user observation |

---

## 5. Required Phase 04 (`/speckit.plan`) — UX/UI Architecture Scope

When authorized by the Project Owner, Phase 04 (`/speckit.plan`) **must include a dedicated UX/UI Architecture section** covering:

1. **Information Architecture**
2. **Sitemap**
3. **User Flows**
4. **Screen Objectives**
5. **Primary Actions**
6. **Navigation Structure**
7. **Design System** *(building on provisionally approved tokens `OQ-12` & interim text logo `OQ-13`)*
8. **Low-fidelity Wireframes**
9. **Responsive Behavior**
10. **Usability Acceptance Criteria**

> *Do **not** execute any of these Phase 04 design activities until explicitly authorized by the Project Owner.*

---

## 6. Relationship to Existing Rules & Gates

- **Constitution:** Reinforces `P01` (MVP First), `P03` (Mobile First), `P04` (Financial Integrity), `P06` (Privacy by Design), `P10` (Security First), and `P13` (Arabic First) via **`P16` (`UX-01`)**.
- **Scope Control:** Complies with **`SCOPE-01`** (`DEC-045`) — adds clarity without expanding modules or workflows.
- **Unchanged Deferrals & Gates:**
  - `OQ-14` / `DEC-006`: Technology stack **Approved** via `DEC-048` *(historical Phase 03 deferral superseded)*.
  - `OQ-06` / `DEC-017`: National ID retention & deletion policy (mandatory pre-production release gate).
  - `OQ-12` / `DEC-002`: Visual brand identity remains provisionally approved.
  - `OQ-13` / `DEC-003`: Official logo deferred (interim text logo active).
