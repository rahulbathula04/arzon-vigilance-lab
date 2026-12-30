# Production-Readiness Audit Report — Arzon Vigilance Lab

**Repository:** `NamaniManideep/arzon-vigilance-lab`  
**Application:** Arzon Vigilance Lab (Arzon Global Labs)  
**Audit Date:** 2026-12-30  
**Audited Branch / Runtime:** `main` · Node `v22.23.5` · npm `12.2.2` · Bun `1.2.14` · OpenJDK `21.0.13`

---

## 1. Executive Summary

Arzon Vigilance Lab is a well-structured, domain-accurate pharmacovigilance training platform covering 33 synthetic ICSR cases across Weeks 1–12, a 360-question randomized timed exam, 12 literature screening abstracts, a PV Operations & Quality desk, and a role-gated Admin / Super Admin portal.

**Overall Verdict: READY AFTER CRITICAL FIXES**

While the **Firestore Security Rules** (`18/18` emulator tests passed), **business-logic/data integrity** (`11/11` logic checks and `6/6` regression tests passed), **TypeScript compilation**, and **responsive landing/auth UI** (`6/6` viewports passed with 0 console/page errors and 0 horizontal overflow) are strong, the platform is **not yet production-ready for high-stakes or 1,000-student deployment** due to:
1. **P0 Security/Integrity Risk (`BUG-001`):** Grading (`gradeIcsrSubmission`, `TimedQuizExam`, `LiteratureDesk`, `OpsQualityDesk`) executes entirely on the client, and `firestore.rules` permits authenticated students to write `accuracyScore`, `criticalErrorCount`, `quizScore`, `screenedCount`, `qcCount`, and `capaCount` directly.
2. **P1 Build Reproducibility (`BUG-005`):** `npm install` fails with `ERESOLVE` (`esbuild@^0.25.0` vs `vite@8.4.6` peerOptional `esbuild@^0.27.0 || ^0.28.0`), and `bun install --frozen-lockfile` fails on `bun 1.2.14` (`UnknownLockfileVersion: 2`).
3. **P1/P2 Defects Found & Fixed During Audit:** Admin Portal `limit(120)` silent truncation & unbounded N+1 reads (`BUG-002`), Admin vs Student progress percentage divergence (`BUG-004`), provider-specific error wording (`BUG-003`), lost in-progress timed quiz state on tab switch (`BUG-006`), stale `LiteratureDesk`/`OpsQualityDesk` draft state (`BUG-006`), unsanitized CSV formula exports (`BUG-007`), and unnecessary Firestore reads for pending/rejected users (`BUG-009`).

---

## 2. Application Architecture Assessment

### Module Dependency Map

```
index.html -> src/main.tsx -> src/App.tsx (ErrorBoundary -> AuthProvider -> WorkspaceProvider -> AppContent)
  ├── Auth & Access Control
  │     ├── src/lib/firebase.ts (Firebase App, Auth, Firestore, PRIMARY_ADMIN_EMAIL)
  │     ├── src/contexts/AuthContext.tsx (Google + Email/Pass auth, email verification gate, category lock, role resolution)
  │     ├── src/components/AuthOnboarding.tsx (Public landing + onboarding form)
  │     └── src/components/AuthAccessModal.tsx (Sign-in / Sign-up / Password reset modal)
  ├── Student Workspace & Grading
  │     ├── src/contexts/WorkspaceContext.tsx (Hydrates caseWork, workspace/{literature,ops,assessment}, trainerReviews, reminders)
  │     ├── src/lib/pvEngine.ts (Week unlock engine, ICSR grader, Naranjo, E2B(R3) XML generator, PRR/ROR)
  │     ├── src/lib/quizEngine.ts (Mulberry32 deterministic 25-Q exam builder)
  │     ├── src/components/OverviewDashboard.tsx
  │     ├── src/components/CaseLibrary.tsx
  │     ├── src/components/IcsrWorkbench.tsx + TerminologyLookupWidget.tsx
  │     ├── src/components/LiteratureDesk.tsx
  │     ├── src/components/OpsQualityDesk.tsx
  │     ├── src/components/AssessmentHub.tsx + TimedQuizExam.tsx
  │     └── src/components/PlatformGuide.tsx
  └── Admin & Super Admin Portal
        ├── src/lib/adminOps.ts (Cohort monitoring, approvals, overrides, reminders, Super Admin seats, Clean Slate, auditLogs)
        ├── src/components/OrgAdminPortal.tsx
        └── src/lib/nonPharmaGuidePdf.ts (jsPDF 7-page guide)
```

### Architectural Observations
- **Single-page state routing:** `App.tsx` uses React state (`activeView`) rather than URL routing; browser back/forward does not navigate between views.
- **No backend server in runtime:** `package.json` declares `express`, `dotenv`, `@types/express`, and `@google/genai`, and `metadata.json` declares `MAJOR_CAPABILITY_SERVER_SIDE_GEMINI_API`, but none are imported in `src/` (`0` matches).
- **Public Firebase config:** `firebase-applet-config.json` contains standard public Firebase web client config (not a secret). No private keys or hardcoded passwords exist in the repository.

---

## 3. Modules Tested & Execution Summary

| Category | Executed | Passed | Failed | Blocked | Notes |
| --- | ---: | ---: | ---: | ---: | --- |
| Build & Static Analysis | 5 | 2 | 3 | 0 | `tsc --noEmit` & `vite build` passed; `npm install`, `bun install --frozen-lockfile`, `npm audit` failed |
| Firestore Rules Emulator (`firebase-tools@14`) | 18 | 18 | 0 | 0 | Executed against live `cloud-firestore-emulator-v1.19.8.jar` |
| Business Logic & Dataset Integrity (`tsx`) | 17 | 17 | 0 | 0 | 11 initial checks + 6 permanent regression tests in `src/lib/pvEngine.test.ts` |
| Browser UI/UX & Responsive (Playwright Chromium) | 6 | 6 | 0 | 0 | Tested at 1920x1080, 1440x900, 1366x768, 768x1024, 390x844, 360x800 |
| Live Authenticated E2E & 2nd Browser | 0 | 0 | 0 | 4 | Blocked: no live Firebase Auth test credentials/project write auth; Chromium only installed |
| **Total** | **46** | **43** | **3** | **4** | All testable paths executed; blockers explicitly documented |

---

## 4. Security Findings

- **Firestore Rules (`firestore.rules`):** Verified with 18 adversarial emulator tests. Default-deny catch-all, email verification requirement (`isVerified()`), strict field allowlists (`hasOnly`), timestamp enforcement (`request.time`), cross-user isolation, 2-seat Super Admin cap (`orgConfig/superAdmins`), primary Super Admin deletion protection, graded Final Exam immutability, and append-only `auditLogs` all **enforced as designed**.
- **P0 Client-Side Grading Trust (`BUG-001`):** Because grading runs in the browser and `firestore.rules` allows owners to write `accuracyScore` and `quizScore`, a technically savvy student can forge scores via Firestore SDK/REST calls. Requires Cloud Functions for authoritative server-side grading.
- **P2 CSV Formula Injection (`BUG-007` — Fixed):** `LiteratureDesk.tsx` and `OpsQualityDesk.tsx` CSV exports lacked leading-character neutralization (`=`, `+`, `-`, `@`, `\t`, `\r`). Fixed during audit.
- **XML Escaping:** Verified `generateE2bR3TrainingXml` escapes `<`, `>`, `&`, `"` safely (`<script>` neutralized).

---

## 5. Functional Findings

- **33 Synthetic Cases (`SYNTHETIC_CASES`):** Verified 33 unique cases across Weeks 1–12. Every valid case's `gold.primaryPtCode` exists in `SIMULATED_MEDDRA`, `gold.suspectActive` resolves in `SIMULATED_WHODRUG`, and submitting gold answers yields `>=90%` accuracy with `0` critical errors.
- **360-Question Quiz Bank (`QUIZ_QUESTION_BANK`):** Verified 360 unique IDs, `>=4` options each, valid `correctIndex`, and deterministic balanced 25-question selection via `buildShuffledExam`.
- **12 Literature Articles (`LITERATURE_ABSTRACTS`):** Verified 12 unique articles with valid `goldDecision` (`include` / `exclude` / `escalate`).
- **Admin vs Student Progress Mismatch (`BUG-004` — Fixed):** `adminOps.ts` used a 45/20/15/10/10 formula while `WorkspaceContext.tsx` used 15/35/15/20/15. Aligned `adminOps.ts` with `WorkspaceContext.tsx`.
- **Timed Quiz Tab Switch Data Loss (`BUG-006` — Fixed):** Switching tabs in `AssessmentHub.tsx` unmounted `TimedQuizExam`, wiping active timer/answers. Fixed by keeping `TimedQuizExam` mounted when hidden.
- **Stale Desk State (`BUG-006` — Fixed):** `LiteratureDesk` and `OpsQualityDesk` now sync local `draft` state via `useEffect` when context state updates.

---

## 6. Performance & Reliability Findings

- **JS Bundle Size (`BUG-008`):** `dist/assets/index-*.js` is **1,899.53 kB** (`564.82 kB` gzipped) with no `React.lazy` route/view splitting. `dist/` totals **40 MB** (`public/assets/aistudio/` is 30 MB, and `vite.config.ts` duplicates `src/assets` into `dist/src/assets`).
- **Admin Portal Scale (`BUG-002` — Fixed):** Raised `limit(120)` to `1000` and batched per-user subcollection reads in chunks of `25` instead of unbounded `Promise.all`. (Note: Beyond 1,000 students, cursor pagination or server-side aggregation is recommended.)
- **Pending User Reads (`BUG-009` — Fixed):** `WorkspaceContext` previously ran 6 Firestore queries for pending/rejected users; now gated on `isApproved`.
- **Playwright Load Metrics:** Landing page loaded in `230–307 ms` (`domContentLoaded` & `load`) with `0` console errors and `0` failed requests across all 6 viewports.

---

## 7. Fixes Implemented During Audit

1. [src/contexts/AuthContext.tsx](file:///home/antigravity/NamaniManideep/arzon-vigilance-lab/src/contexts/AuthContext.tsx): Fixed portal lock error message (`"This account..."` instead of `"This Google account..."`).
2. [src/contexts/WorkspaceContext.tsx](file:///home/antigravity/NamaniManideep/arzon-vigilance-lab/src/contexts/WorkspaceContext.tsx): Gated `hydrate()` on `isApproved` to avoid unnecessary Firestore reads for pending/rejected accounts.
3. [src/components/LiteratureDesk.tsx](file:///home/antigravity/NamaniManideep/arzon-vigilance-lab/src/components/LiteratureDesk.tsx): Synced `draft` state on context updates and sanitized CSV exports against formula injection.
4. [src/components/OpsQualityDesk.tsx](file:///home/antigravity/NamaniManideep/arzon-vigilance-lab/src/components/OpsQualityDesk.tsx): Synced `draft` state on context updates and sanitized CSV exports against formula injection.
5. [src/components/AssessmentHub.tsx](file:///home/antigravity/NamaniManideep/arzon-vigilance-lab/src/components/AssessmentHub.tsx): Preserved `TimedQuizExam` mount state across tab switches.
6. [src/lib/adminOps.ts](file:///home/antigravity/NamaniManideep/arzon-vigilance-lab/src/lib/adminOps.ts): Increased cohort query limits to `1000`, batched per-user subcollection reads in chunks of `25`, and aligned `completionPct` with `WorkspaceContext.computeWeightedProgress`.
7. [src/lib/pvEngine.test.ts](file:///home/antigravity/NamaniManideep/arzon-vigilance-lab/src/lib/pvEngine.test.ts): Added permanent regression unit test suite (`6/6` passing via `npx tsx --test src/lib/pvEngine.test.ts`).

---

## 8. Outstanding Risks & Production-Readiness Verdict

1. **Client-side grading (`BUG-001`, P0):** Must be moved to Cloud Functions if exam/case scores are used for formal certification.
2. **Dependency lockfile & peer conflict (`BUG-005`, P1):** `esbuild` version in `package.json` and `bun.lock` compatibility must be resolved for clean CI/CD installs.
3. **Bundle size (`BUG-008`, P2):** Code-splitting and asset cleanup recommended before high-traffic mobile rollout.

**Final Verdict:** **READY AFTER CRITICAL FIXES**
