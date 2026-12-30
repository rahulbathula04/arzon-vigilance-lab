# Test Case Inventory — Arzon Vigilance Lab

## 1. Build & Static Analysis

| ID | Test Case | Type | Status | Result / Evidence |
| --- | --- | --- | --- | --- |
| TC-BLD-01 | `npm install --no-audit --no-fund` | Automated | **FAIL** | `ERESOLVE`: `esbuild@^0.25.0` conflicts with `vite@8.4.6` (`peerOptional esbuild@^0.27.0 \|\| ^0.28.0`) |
| TC-BLD-02 | `bun install --frozen-lockfile` | Automated | **FAIL** | `UnknownLockfileVersion: failed to parse lockfile: 'bun.lock'` on Bun `1.2.14` |
| TC-BLD-03 | `npm audit --omit=dev` | Automated | **FAIL** | `ENOLOCK`: requires `package-lock.json` |
| TC-BLD-04 | `npm run lint` (`tsc --noEmit`) | Automated | **PASS** | Exit code 0, zero TypeScript errors (re-verified after all fixes) |
| TC-BLD-05 | `npm run build` (`vite build`) | Automated | **PASS** | Built in 1.79s; warning: `index-*.js` is 1,899.53 kB (>500 kB) |

## 2. Firestore Security Rules (Firebase Firestore Emulator v1.19.8)

| ID | Test Case | Type | Status | Result / Evidence |
| --- | --- | --- | --- | --- |
| TC-SEC-01 | Default-deny blocks arbitrary collection read/write | Automated (Emulator) | **PASS** | `assertFails` on `secretCollection/doc1` |
| TC-SEC-02 | `/test/connection` allows public `get`, denies `write` | Automated (Emulator) | **PASS** | Unauthenticated `getDoc` succeeds, `setDoc` fails |
| TC-SEC-03 | Unauthenticated user denied `/users` read/create | Automated (Emulator) | **PASS** | `assertFails` on `getDoc` and `setDoc` |
| TC-SEC-04 | Unverified email user denied `/users` create | Automated (Emulator) | **PASS** | `email_verified: false` rejected |
| TC-SEC-05 | Student cannot self-register as `admin`, `approved`, `isSuperAdmin`, or inject fields | Automated (Emulator) | **PASS** | All 5 escalation payloads rejected |
| TC-SEC-06 | Verified student can self-register as `pending` student | Automated (Emulator) | **PASS** | `assertSucceeds` |
| TC-SEC-07 | Student A cannot read, list, update, or delete Student B | Automated (Emulator) | **PASS** | Cross-user isolation enforced |
| TC-SEC-08 | Student cannot escalate own `role`, `approvalStatus`, `isSuperAdmin`, or `unlockedWeekOverride` | Automated (Emulator) | **PASS** | All 4 escalation updates rejected |
| TC-SEC-09 | Pending admin has zero admin privileges | Automated (Emulator) | **PASS** | `users` list and approval update rejected |
| TC-SEC-10 | Approved Admin can approve student, cannot approve admin or escalate roles | Automated (Emulator) | **PASS** | Student approval succeeds; admin approval/rejection & `/admins` write fail |
| TC-SEC-11 | Super Admin 2-seat cap enforced (`orgConfig/superAdmins`) | Automated (Emulator) | **PASS** | Seat #2 succeeds; Seat #3 fails |
| TC-SEC-12 | Primary Super Admin (`manideepnamani@gmail.com`) protected from deletion | Automated (Emulator) | **PASS** | Delete by Super Admin #2 rejected on both `/superAdmins` and `/users` |
| TC-SEC-13 | Practice `caseWork` owner-isolated | Automated (Emulator) | **PASS** | Student A write succeeds; Student B read/write fails |
| TC-SEC-14 | Graded Final Exam (`PV-FINAL-EXAM`) immutable for student, resettable by Admin | Automated (Emulator) | **PASS** | Student update/delete fails; Admin delete succeeds |
| TC-SEC-15 | `workspace/{docId}` restricted to `literature`/`ops`/`assessment` and owner | Automated (Emulator) | **PASS** | Arbitrary `docId` and student delete rejected |
| TC-SEC-16 | `trainerReviews` student-write & list denied; Admin `vivaScore` 0–15 enforced | Automated (Emulator) | **PASS** | Score 16 fails; score 14 succeeds |
| TC-SEC-17 | `reminders` student can read own and mark `read` without altering `message` | Automated (Emulator) | **PASS** | Message tamper fails; status update succeeds |
| TC-SEC-18 | `auditLogs` append-only by Admin, readable only by Super Admin, immutable | Automated (Emulator) | **PASS** | Student create fails; Admin read fails; Super Admin update/delete fails |

## 3. Business Logic & Dataset Integrity (`npx tsx --test src/lib/pvEngine.test.ts`)

| ID | Test Case | Type | Status | Result / Evidence |
| --- | --- | --- | --- | --- |
| TC-LOG-01 | `SYNTHETIC_CASES` has 33 unique cases across Weeks 1–12 | Automated | **PASS** | 33 unique IDs, all 12 weeks populated |
| TC-LOG-02 | All valid cases' gold MedDRA PT codes exist in `SIMULATED_MEDDRA` | Automated | **PASS** | 100% matched |
| TC-LOG-03 | All valid cases' gold suspect active ingredients exist in `SIMULATED_WHODRUG` | Automated | **PASS** | 100% matched |
| TC-LOG-04 | All 33 cases achieve >=90% and 0 critical errors with gold payload | Automated | **PASS** | Verified via `gradeIcsrSubmission` |
| TC-LOG-05 | `QUIZ_QUESTION_BANK` has 360 unique MCQs with valid `correctIndex` | Automated | **PASS** | 360 unique IDs, >=4 options each |
| TC-LOG-06 | `buildShuffledExam` generates balanced 25-Q exam deterministically | Automated | **PASS** | Same seed -> identical; different seed -> different |
| TC-LOG-07 | `LITERATURE_ABSTRACTS` has 12 unique articles with valid `goldDecision` | Automated | **PASS** | 12 unique articles |
| TC-LOG-08 | `computeWeekUnlockStatus` enforces sequential unlock and `overrideMaxWeek` | Automated | **PASS** | W1->W2 after 2 passes >=60%; override=6 unlocks W6 |
| TC-LOG-09 | `calculateDisproportionality` handles zero inputs without NaN/Infinity | Automated | **PASS** | Finite PRR, ROR, chi-square; signal detection accurate |
| TC-LOG-10 | `generateE2bR3TrainingXml` escapes XML special characters | Automated | **PASS** | `<script>` escaped to `&lt;script&gt;` |
| TC-LOG-11 | `addDays` handles valid and invalid dates safely | Automated | **PASS** | Valid adds days; empty/invalid returns `—` |

## 4. Browser UI/UX & Responsive Testing (Playwright Chromium)

| ID | Test Case | Type | Status | Result / Evidence |
| --- | --- | --- | --- | --- |
| TC-UI-01 | `1920 x 1080` Desktop render, modal open/validate/Escape, 0 console/page errors | Automated (Playwright) | **PASS** | `scrollWidth=1920`, `overflowX=false`, 55/55 images loaded, 0 errors |
| TC-UI-02 | `1440 x 900` Desktop render, 0 overflow, 0 errors | Automated (Playwright) | **PASS** | `scrollWidth=1440`, `overflowX=false`, 0 errors |
| TC-UI-03 | `1366 x 768` Laptop render, 0 overflow, 0 errors | Automated (Playwright) | **PASS** | `scrollWidth=1366`, `overflowX=false`, 0 errors |
| TC-UI-04 | `768 x 1024` Tablet render, 0 overflow, 0 errors | Automated (Playwright) | **PASS** | `scrollWidth=768`, `overflowX=false`, 0 errors |
| TC-UI-05 | `390 x 844` Mobile render, modal open/validate/Escape, 0 overflow | Automated (Playwright) | **PASS** | `scrollWidth=390`, `overflowX=false`, 0 errors |
| TC-UI-06 | `360 x 800` Small Mobile render, 0 overflow, 0 errors | Automated (Playwright) | **PASS** | `scrollWidth=360`, `overflowX=false`, 0 errors |

## 5. Blocked / Not Executed Tests

| ID | Test Case | Status | Blocker Reason |
| --- | --- | --- | --- |
| TC-BLK-01 | Live Firebase Auth E2E (Google OAuth, Email/Pass signup, email verification link, password reset) | **BLOCKED** | Requires live Firebase Auth project credentials and real email inbox interaction |
| TC-BLK-02 | Authenticated browser E2E across Student Dashboard, ICSR Workbench, and Admin Portal | **BLOCKED** | Depends on TC-BLK-01 authenticated session |
| TC-BLK-03 | Cross-browser testing (Firefox / WebKit) | **BLOCKED** | Only Chromium browser binary available in sandbox |
| TC-BLK-04 | 1,000-student live Firestore load benchmark | **BLOCKED** | Production Firestore cannot be populated with synthetic load |
