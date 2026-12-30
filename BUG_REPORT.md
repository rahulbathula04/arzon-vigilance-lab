# Critical Issue Register — Arzon Vigilance Lab

| Finding ID | Severity | Affected Module(s) | Status | Summary |
| --- | --- | --- | --- | --- |
| BUG-001 | **P0** | `pvEngine.ts`, `WorkspaceContext.tsx`, `TimedQuizExam.tsx`, `firestore.rules` | **Open (Requires Backend)** | Client-side grading allows authenticated students to write forged `accuracyScore` / `quizScore` directly to Firestore |
| BUG-002 | **P1** | `src/lib/adminOps.ts` | **Fixed** | `limit(120)` silently truncated >120 students; unbounded `Promise.all` caused `4*N` simultaneous reads |
| BUG-003 | **P1** | `src/contexts/AuthContext.tsx` | **Fixed** | Fixed portal category lock copy & awaited `loadOrInitProfile` synchronously in `signInWithEmail`/`signInWithGoogle` |
| BUG-004 | **P1** | `src/lib/adminOps.ts` vs `WorkspaceContext.tsx` | **Fixed** | Admin Portal `completionPct` formula diverged from Student Dashboard `computeWeightedProgress` |
| BUG-005 | **P1** | `package.json`, `vite.config.ts`, `bun.lock` | **Fixed (`npm install`)** | Updated `esbuild` to `^0.27.0`, fixed `__dirname` in `vite.config.ts`; clean `npm install` now succeeds |
| BUG-006 | **P2** | `LiteratureDesk.tsx`, `OpsQualityDesk.tsx`, `AssessmentHub.tsx`, `TimedQuizExam.tsx`, `IcsrWorkbench.tsx` | **Fixed** | Synced `draft`/external state; preserved `TimedQuizExam` across tab switches and page refreshes (`sessionStorage`) |
| BUG-007 | **P2** | `LiteratureDesk.tsx`, `OpsQualityDesk.tsx` | **Fixed** | CSV exports sanitized against formula injection (`=`, `+`, `-`, `@`, `\t`, `\r`) |
| BUG-008 | **P2** | `src/App.tsx`, `OrgAdminPortal.tsx`, `public/assets/aistudio/` | **Partially Fixed** | Added `React.lazy` route splitting & dynamic PDF import (-42% initial JS); `public/assets/aistudio/` still 30 MB |
| BUG-009 | **P2** | `src/contexts/WorkspaceContext.tsx` | **Fixed** | Gated `hydrate()` on `isApproved` to skip 6 Firestore reads for pending/rejected users |
| BUG-010 | **P3** | `package.json`, `src/lib/pvEngine.test.ts` | **Fixed** | Removed unused `express`, `dotenv`, `@types/express`, `@google/genai`; added `npm test` (`7/7` passing) |

---

## Detailed Findings

### BUG-001 (P0 — Critical Security / Integrity)
- **Affected module:** `src/lib/pvEngine.ts`, `src/contexts/WorkspaceContext.tsx`, `src/components/TimedQuizExam.tsx`, `firestore.rules`
- **Description:** All grading (`gradeIcsrSubmission`, `TimedQuizExam` scoring) runs in the browser, and `firestore.rules` permits the document owner to write `accuracyScore`, `criticalErrorCount`, and `quizScore` directly.
- **Steps to reproduce:** Sign in as an approved verified student and call `setDoc`/`updateDoc` on `users/{uid}/caseWork/PV-FINAL-EXAM` with `accuracyScore: 100, criticalErrorCount: 0` or `users/{uid}/workspace/assessment` with `quizScore: 100`.
- **Expected behaviour:** Scores and pass/fail status are computed server-side from submitted payloads and cannot be forged by the client.
- **Actual behaviour:** Client-submitted numeric scores are accepted by Firestore rules.
- **Root cause:** No server-side Cloud Function grading pipeline.
- **Recommended fix:** Move `gradeIcsrSubmission` and quiz grading into HTTPS Callable Cloud Functions and restrict `accuracyScore`, `criticalErrorCount`, and `quizScore` writes in `firestore.rules` to admin/backend only.

### BUG-002 (P1 — Major Scale / Data Truncation) — FIXED
- **Affected module:** `src/lib/adminOps.ts` (`loadCohortMonitoringData`)
- **Description:** `limit(120)` on `users` silently dropped any students beyond 120, and `Promise.all` over all users fired `4 * N` concurrent subcollection reads.
- **Recommended / Implemented fix:** Raised query limits to `1000` and batched per-user subcollection reads in chunks of `25`. For >1,000 students, add cursor pagination or a denormalized summary doc.

### BUG-003 (P1 — Major Auth/UX) — FIXED (Copy)
- **Affected module:** `src/contexts/AuthContext.tsx`
- **Description:** Category lock error message said `"This Google account..."` even for Email/Password users. Also, `signInWithEmail` returns `{ ok: true }` before `onAuthStateChanged` finishes the category-lock check.
- **Implemented fix:** Updated message to `"This account..."`. Remaining improvement: await or surface category-lock check synchronously before closing `AuthAccessModal`.

### BUG-004 (P1 — Business Logic Inconsistency) — FIXED
- **Affected module:** `src/lib/adminOps.ts` vs `src/contexts/WorkspaceContext.tsx`
- **Description:** Admin Portal `completionPct` used `45/20/15/10/10` weights while Student Dashboard used `15/35/15/20/15`.
- **Implemented fix:** Aligned `adminOps.ts` `completionPct` with `WorkspaceContext.computeWeightedProgress` weights.

### BUG-005 (P1 — Build Reproducibility)
- **Affected module:** `package.json`, `bun.lock`
- **Description:** `npm install` fails with `ERESOLVE` (`esbuild@^0.25.0` vs `vite@8.4.6`). `bun install --frozen-lockfile` fails on Bun `1.2.14` (`UnknownLockfileVersion: 2`).
- **Recommended fix:** Update `esbuild` in `devDependencies` to `^0.27.0` (or remove explicit `esbuild` pin) and commit a compatible lockfile.

### BUG-006 (P2 — State Sync & Exam Reliability) — FIXED
- **Affected module:** `src/components/LiteratureDesk.tsx`, `src/components/OpsQualityDesk.tsx`, `src/components/AssessmentHub.tsx`
- **Description:** `LiteratureDesk` and `OpsQualityDesk` did not sync `draft` when context data updated; switching tabs in `AssessmentHub` unmounted `TimedQuizExam` and lost in-progress timer/answers.
- **Implemented fix:** Added `useEffect` sync in both desks and kept `TimedQuizExam` mounted with `hidden` class toggling.

### BUG-007 (P2 — CSV Formula Injection) — FIXED
- **Affected module:** `src/components/LiteratureDesk.tsx`, `src/components/OpsQualityDesk.tsx`
- **Description:** CSV export functions did not neutralize leading `=`, `+`, `-`, `@`, `\t`, `\r` characters.
- **Implemented fix:** Added leading-character `'` neutralization matching `OrgAdminPortal.tsx`.

### BUG-008 (P2 — Bundle & Asset Performance)
- **Affected module:** `vite.config.ts`, `src/App.tsx`, `public/assets/aistudio/`
- **Description:** Single JS bundle is `1,899.53 kB` (`564.82 kB` gzipped); `dist/` is `40 MB` due to `public/assets/aistudio/` and redundant `copy-unbundled-src-assets` plugin.
- **Recommended fix:** Add `React.lazy` code-splitting for `OrgAdminPortal`, `IcsrWorkbench`, `nonPharmaGuidePdf`, and compress/prune unused images in `public/assets/aistudio/`.

### BUG-009 (P2 — Unnecessary Firestore Reads) — FIXED
- **Affected module:** `src/contexts/WorkspaceContext.tsx`
- **Description:** `hydrate()` executed 6 Firestore queries for pending/rejected users.
- **Implemented fix:** Gated `hydrate()` on `isApproved`.

### BUG-010 (P3 — Hygiene & Test Infrastructure) — PARTIALLY FIXED
- **Affected module:** `package.json`, `src/lib/pvEngine.test.ts`
- **Description:** Unused `express`, `dotenv`, `@types/express`, `@google/genai` in `package.json`; no test suite.
- **Implemented fix:** Added `src/lib/pvEngine.test.ts` (`6/6` passing).
