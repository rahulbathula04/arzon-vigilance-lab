import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { SYNTHETIC_CASES } from '../data/cases';
import {
  INITIAL_OPS_CAPAS,
  INITIAL_OPS_QC_ERRORS,
  INITIAL_OPS_QUERIES,
  INITIAL_OPS_QUEUE,
  INITIAL_OPS_RECONCILIATION,
  LITERATURE_ABSTRACTS,
} from '../data/literatureAndQuiz';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  computeWeekUnlockStatus,
  createBlankIcsrPayload,
  gradeIcsrSubmission,
  MIN_PASS_ACCURACY_TO_UNLOCK,
  REQUIRED_CASES_PER_WEEK,
  safeSerializeJson,
  type WeekUnlockProgress,
} from '../lib/pvEngine';
import type {
  AssessmentWorkspaceState,
  CaseWorkRecord,
  IcsrPayload,
  LiteratureWorkspaceState,
  OpsQualityWorkspaceState,
  ReminderRecord,
  TrainerReviewRecord,
} from '../types/pv';
import { useAuth } from './AuthContext';

const DEFAULT_LIT_STATE: LiteratureWorkspaceState = {
  searchLogs: [
    {
      id: 'LOG-1',
      database: 'PubMed (Simulated)',
      dateRun: '2026-12-10',
      booleanQuery: '("adverse drug reaction" OR "case report" OR "toxicity") AND ("2026"[dp])',
      hitsCount: 12,
      notes: 'Baseline monthly literature surveillance sweep across India & global journals.',
    },
  ],
  screenings: {},
  findingsSummary: '',
};

const DEFAULT_OPS_STATE: OpsQualityWorkspaceState = {
  queue: INITIAL_OPS_QUEUE,
  queries: INITIAL_OPS_QUERIES,
  reconciliation: INITIAL_OPS_RECONCILIATION,
  qcErrors: INITIAL_OPS_QC_ERRORS,
  capas: INITIAL_OPS_CAPAS,
  handoverNotes: '',
};

const DEFAULT_ASSESSMENT_STATE: AssessmentWorkspaceState = {
  quizAnswers: {},
  quizSubmitted: false,
  quizScore: 0,
  signalLabCompleted: false,
  signalNotes: '',
  vivaSelfChecks: {},
};

interface WorkspaceContextValue {
  loading: boolean;
  caseWorks: Record<string, CaseWorkRecord>;
  literature: LiteratureWorkspaceState;
  ops: OpsQualityWorkspaceState;
  assessment: AssessmentWorkspaceState;
  trainerReview: TrainerReviewRecord | null;
  reminders: ReminderRecord[];
  unreadReminderCount: number;
  markReminderRead: (reminderId: string) => Promise<void>;
  saveStatus: string;
  saveCaseWork: (caseId: string, payload: IcsrPayload, submitForGrade?: boolean) => Promise<CaseWorkRecord>;
  saveLiterature: (next: LiteratureWorkspaceState) => Promise<void>;
  saveOps: (next: OpsQualityWorkspaceState) => Promise<void>;
  saveAssessment: (next: AssessmentWorkspaceState) => Promise<void>;
  promoteLitToCase: (abstractId: string, title: string, abstractText: string, drug?: string, event?: string) => Promise<void>;
  unlockedWeek: number;
  weekProgress: Record<number, WeekUnlockProgress>;
  requiredCasesPerWeek: number;
  minPassAccuracy: number;
  trainerUnlockAll: boolean;
  setTrainerUnlockAll: (val: boolean) => void;
  isWeekUnlocked: (weekNumber: number) => boolean;
  screenedLitCount: number;
  totalLitCount: number;
  isProject2Unlocked: boolean;
  isProject3Unlocked: boolean;
  project2LockReason: string;
  project3LockReason: string;
  getNextUnlockedCaseId: (afterCaseId?: string) => string;
  computeWeightedProgress: () => {
    knowledge: number;
    icsr: number;
    literature: number;
    ops: number;
    viva: number;
    total: number;
    finalExamAccuracy: number;
    finalExamCritErrors: number;
    finalExamSubmitted: boolean;
  };
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const { authReady, firebaseUser, profile, isTrainer, isApproved, touchActivity } = useAuth();
  const [loading, setLoading] = useState(true);
  const [caseWorks, setCaseWorks] = useState<Record<string, CaseWorkRecord>>({});
  const [literature, setLiterature] = useState<LiteratureWorkspaceState>(DEFAULT_LIT_STATE);
  const [ops, setOps] = useState<OpsQualityWorkspaceState>(DEFAULT_OPS_STATE);
  const [assessment, setAssessment] = useState<AssessmentWorkspaceState>(DEFAULT_ASSESSMENT_STATE);
  const [trainerReview, setTrainerReview] = useState<TrainerReviewRecord | null>(null);
  const [reminders, setReminders] = useState<ReminderRecord[]>([]);
  const [saveStatus, setSaveStatus] = useState('');
  const [trainerUnlockAll, setTrainerUnlockAll] = useState(true);

  const uid = firebaseUser?.uid;
  const onboardingComplete = profile?.onboardingComplete;

  useEffect(() => {
    if (!authReady || !uid || !onboardingComplete || !isApproved) {
      setLoading(false);
      return;
    }

    let cancelled = false;
    async function hydrate() {
      setLoading(true);
      try {
        // 1. Load ICSR caseWork subcollection (bounded)
        const cwPath = `users/${uid}/caseWork`;
        const cwSnap = await getDocs(query(collection(db, cwPath), limit(60)));
        const nextCases: Record<string, CaseWorkRecord> = {};
        cwSnap.forEach((d) => {
          const data = d.data();
          try {
            const parsed = JSON.parse(String(data.payloadJson || '{}'));
            nextCases[d.id] = {
              caseId: d.id,
              ownerId: String(data.ownerId || uid),
              status: data.status || 'draft',
              isFinalExam: Boolean(data.isFinalExam),
              accuracyScore: Number(data.accuracyScore || 0),
              criticalErrorCount: Number(data.criticalErrorCount || 0),
              payload: parsed.payload || parsed,
              grade: parsed.grade,
              updatedAt: data.updatedAt?.toDate?.()?.toISOString?.() || undefined,
            };
          } catch {
            // ignore corrupt JSON
          }
        });

        // 2. Load workspace docs + trainer review + direct reminders (bounded)
        const wsPath = `users/${uid}/workspace`;
        const [litSnap, opsSnap, asmSnap, revSnap, remSnap] = await Promise.all([
          getDoc(doc(db, wsPath, 'literature')),
          getDoc(doc(db, wsPath, 'ops')),
          getDoc(doc(db, wsPath, 'assessment')),
          getDoc(doc(db, 'trainerReviews', uid!)),
          getDocs(
            query(
              collection(db, 'reminders'),
              where('studentUid', '==', uid!),
              limit(25)
            )
          ).catch(() => null),
        ]);

        if (!cancelled) {
          setCaseWorks(nextCases);
          if (litSnap.exists()) {
            try {
              setLiterature(JSON.parse(String(litSnap.data().payloadJson)));
            } catch {
              setLiterature(DEFAULT_LIT_STATE);
            }
          } else {
            setLiterature(DEFAULT_LIT_STATE);
          }
          if (opsSnap.exists()) {
            try {
              setOps(JSON.parse(String(opsSnap.data().payloadJson)));
            } catch {
              setOps(DEFAULT_OPS_STATE);
            }
          } else {
            setOps(DEFAULT_OPS_STATE);
          }
          if (asmSnap.exists()) {
            try {
              setAssessment(JSON.parse(String(asmSnap.data().payloadJson)));
            } catch {
              setAssessment(DEFAULT_ASSESSMENT_STATE);
            }
          } else {
            setAssessment(DEFAULT_ASSESSMENT_STATE);
          }
          if (revSnap.exists()) {
            const r = revSnap.data();
            setTrainerReview({
              studentUid: String(r.studentUid),
              trainerUid: String(r.trainerUid),
              vivaScore: Number(r.vivaScore || 0),
              notes: String(r.notes || ''),
              completionStatus: r.completionStatus || 'in_progress',
              updatedAt: r.updatedAt?.toDate?.()?.toISOString?.() || undefined,
            });
          } else {
            setTrainerReview(null);
          }
          if (remSnap) {
            const loadedReminders: ReminderRecord[] = [];
            remSnap.forEach((docSnap) => {
              const r = docSnap.data();
              loadedReminders.push({
                id: docSnap.id,
                studentUid: String(r.studentUid || uid),
                senderUid: String(r.senderUid || ''),
                senderName: String(r.senderName || 'Arzon Team'),
                senderRole: r.senderRole === 'admin' ? 'admin' : 'trainer',
                category: (r.category as ReminderRecord['category']) || 'general',
                message: String(r.message || ''),
                status: r.status === 'read' ? 'read' : 'unread',
                createdAtIso: r.createdAt?.toDate?.()?.toISOString?.() || undefined,
                readAtIso: r.readAt?.toDate?.()?.toISOString?.() || undefined,
              });
            });
            loadedReminders.sort((a, b) => (b.createdAtIso || '').localeCompare(a.createdAtIso || ''));
            setReminders(loadedReminders);
          } else {
            setReminders([]);
          }
        }
      } catch (err) {
        console.error('Workspace hydrate error:', err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    hydrate();
    return () => {
      cancelled = true;
    };
  }, [authReady, uid, onboardingComplete, isApproved]);

  const showSaved = useCallback((label: string) => {
    setSaveStatus(label);
    window.setTimeout(() => {
      setSaveStatus((prev) => (prev === label ? '' : prev));
    }, 2800);
  }, []);

  const markReminderRead = useCallback(async (reminderId: string) => {
    if (!uid) return;
    try {
      await updateDoc(doc(db, 'reminders', reminderId), {
        status: 'read',
        readAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setReminders((prev) =>
        prev.map((r) =>
          r.id === reminderId ? { ...r, status: 'read', readAtIso: new Date().toISOString() } : r
        )
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `reminders/${reminderId}`);
    }
  }, [uid]);

  const saveCaseWork = useCallback(
    async (caseId: string, payload: IcsrPayload, submitForGrade = false): Promise<CaseWorkRecord> => {
      if (!uid) throw new Error('Not authenticated');
      const spec = SYNTHETIC_CASES.find((c) => c.id === caseId) || SYNTHETIC_CASES[0];
      const grade = gradeIcsrSubmission(spec, payload);
      const isFinalExam = Boolean(spec.isFinalExam);
      const existing = caseWorks[caseId];
      const status: 'draft' | 'submitted' | 'graded' = submitForGrade ? 'graded' : existing?.status === 'graded' ? 'graded' : 'draft';
      const serialized = safeSerializeJson({ payload, grade }, 59500);
      const path = `users/${uid}/caseWork/${caseId}`;

      try {
        const ref = doc(db, 'users', uid, 'caseWork', caseId);
        const snap = await getDoc(ref);
        if (snap.exists()) {
          await updateDoc(ref, {
            status,
            accuracyScore: grade.accuracyScore,
            criticalErrorCount: grade.criticalErrors.length,
            payloadJson: serialized,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(ref, {
            caseId,
            ownerId: uid,
            status,
            isFinalExam,
            accuracyScore: grade.accuracyScore,
            criticalErrorCount: grade.criticalErrors.length,
            payloadJson: serialized,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, path);
      }

      const record: CaseWorkRecord = {
        caseId,
        ownerId: uid,
        status,
        isFinalExam,
        accuracyScore: grade.accuracyScore,
        criticalErrorCount: grade.criticalErrors.length,
        payload,
        grade,
        updatedAt: new Date().toISOString(),
      };
      setCaseWorks((prev) => ({ ...prev, [caseId]: record }));
      touchActivity();
      showSaved(submitForGrade ? `Graded (${grade.accuracyScore}%)` : 'Draft saved');
      return record;
    },
    [uid, caseWorks, showSaved, touchActivity]
  );

  const saveLiterature = useCallback(
    async (next: LiteratureWorkspaceState) => {
      if (!uid) return;
      const screenedCount = Object.values(next.screenings).filter((s) => s.decision !== 'unscreened').length;
      const includedCount = Object.values(next.screenings).filter((s) => s.decision === 'include' || s.decision === 'escalate').length;
      const serialized = safeSerializeJson(next, 59500);
      const path = `users/${uid}/workspace/literature`;
      try {
        const ref = doc(db, 'users', uid, 'workspace', 'literature');
        const snap = await getDoc(ref);
        if (snap.exists()) {
          await updateDoc(ref, {
            screenedCount,
            includedCount,
            payloadJson: serialized,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(ref, {
            ownerId: uid,
            screenedCount,
            includedCount,
            payloadJson: serialized,
            updatedAt: serverTimestamp(),
          });
        }
        setLiterature(next);
        touchActivity();
        showSaved('Literature saved');
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, path);
      }
    },
    [uid, showSaved, touchActivity]
  );

  const saveOps = useCallback(
    async (next: OpsQualityWorkspaceState) => {
      if (!uid) return;
      const serialized = safeSerializeJson(next, 59500);
      const path = `users/${uid}/workspace/ops`;
      try {
        const ref = doc(db, 'users', uid, 'workspace', 'ops');
        const snap = await getDoc(ref);
        if (snap.exists()) {
          await updateDoc(ref, {
            qcCount: next.qcErrors.length,
            capaCount: next.capas.length,
            payloadJson: serialized,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(ref, {
            ownerId: uid,
            qcCount: next.qcErrors.length,
            capaCount: next.capas.length,
            payloadJson: serialized,
            updatedAt: serverTimestamp(),
          });
        }
        setOps(next);
        touchActivity();
        showSaved('Operations desk saved');
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, path);
      }
    },
    [uid, showSaved, touchActivity]
  );

  const saveAssessment = useCallback(
    async (next: AssessmentWorkspaceState) => {
      if (!uid) return;
      const serialized = safeSerializeJson(next, 39500);
      const path = `users/${uid}/workspace/assessment`;
      try {
        const ref = doc(db, 'users', uid, 'workspace', 'assessment');
        const snap = await getDoc(ref);
        if (snap.exists()) {
          await updateDoc(ref, {
            quizScore: Math.min(100, Math.max(0, Math.round(next.quizScore))),
            signalLabCompleted: Boolean(next.signalLabCompleted),
            payloadJson: serialized,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(ref, {
            ownerId: uid,
            quizScore: Math.min(100, Math.max(0, Math.round(next.quizScore))),
            signalLabCompleted: Boolean(next.signalLabCompleted),
            payloadJson: serialized,
            updatedAt: serverTimestamp(),
          });
        }
        setAssessment(next);
        touchActivity();
        showSaved('Assessment saved');
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, path);
      }
    },
    [uid, showSaved, touchActivity]
  );

  const promoteLitToCase = useCallback(
    async (abstractId: string, title: string, abstractText: string, drug?: string, event?: string) => {
      // Pre-populate a practice case note into PV-CASE-101 or keep note inside literature screening
      const targetSpec = SYNTHETIC_CASES[0];
      const existingPayload = caseWorks[targetSpec.id]?.payload || createBlankIcsrPayload(targetSpec);
      const updated = {
        ...existingPayload,
        validityNote: `${existingPayload.validityNote ? existingPayload.validityNote + '\n' : ''}Promoted from Literature ${abstractId}: ${title} (${drug || 'suspect drug'} / ${event || 'event'}). Abstract excerpt: ${abstractText.slice(0, 140)}...`,
      };
      await saveCaseWork(targetSpec.id, updated, false);
      const nextLit: LiteratureWorkspaceState = {
        ...literature,
        screenings: {
          ...literature.screenings,
          [abstractId]: {
            ...(literature.screenings[abstractId] || {
              abstractId,
              decision: 'include',
              rationale: '',
              duplicateCheckDone: false,
              duplicateMatchId: '',
              extractionSummary: '',
              escalationNote: '',
            }),
            decision: 'include',
            promotedCaseId: targetSpec.id,
          },
        },
      };
      await saveLiterature(nextLit);
    },
    [caseWorks, literature, saveCaseWork, saveLiterature]
  );

  const computeWeightedProgress = useCallback(() => {
    // 1. Knowledge & Regulatory Fundamentals (15%)
    const knowledge = assessment.quizSubmitted
      ? Math.round((assessment.quizScore / 100) * 15)
      : 0;

    // 2. ICSR Case Processing Practical (35%)
    const gradedPractice = Object.values(caseWorks).filter(
      (cw) => !cw.isFinalExam && cw.status === 'graded'
    );
    const avgPractice =
      gradedPractice.length > 0
        ? gradedPractice.reduce((acc, c) => acc + c.accuracyScore, 0) / gradedPractice.length
        : 0;
    const coverageBonus = Math.min(1, gradedPractice.length / 3);
    const finalExam = caseWorks['PV-FINAL-EXAM'];
    const icsrRaw = finalExam?.status === 'graded'
      ? avgPractice * 0.5 + finalExam.accuracyScore * 0.5
      : avgPractice * coverageBonus;
    const icsr = Math.min(35, Math.round((icsrRaw / 100) * 35));

    // 3. Literature Surveillance (15%)
    const screened = Object.values(literature.screenings).filter((s) => s.decision !== 'unscreened');
    const correctLit = screened.filter((s) => {
      const ref = LITERATURE_ABSTRACTS.find((a) => a.id === s.abstractId);
      return ref && ref.goldDecision === s.decision;
    }).length;
    const litCoverage = Math.min(1, screened.length / Math.max(1, LITERATURE_ABSTRACTS.length));
    const litAccuracy = screened.length > 0 ? correctLit / screened.length : 0;
    const literaturePts = Math.min(15, Math.round(litCoverage * (0.4 + 0.6 * litAccuracy) * 15));

    // 4. PV Operations & Quality Desk (20%)
    const reconciledCount = ops.reconciliation.filter((r) => r.reconciled).length;
    const resolvedQc = ops.qcErrors.filter((q) => q.status !== 'Open').length;
    const opsRatio =
      (Math.min(1, reconciledCount / Math.max(1, ops.reconciliation.length)) * 0.3) +
      (Math.min(1, resolvedQc / Math.max(1, ops.qcErrors.length)) * 0.25) +
      (Math.min(1, ops.capas.length / 2) * 0.25) +
      (ops.handoverNotes.trim().length > 40 ? 0.2 : 0);
    const opsPts = Math.min(20, Math.round(opsRatio * 20));

    // 5. Technical Viva & Documentation (15%)
    const vivaSelfChecked = Object.values(assessment.vivaSelfChecks).filter(Boolean).length;
    const vivaPts = trainerReview
      ? Math.min(15, Math.round(trainerReview.vivaScore))
      : Math.min(12, Math.round((vivaSelfChecked / 8) * 10));

    return {
      knowledge,
      icsr,
      literature: literaturePts,
      ops: opsPts,
      viva: vivaPts,
      total: knowledge + icsr + literaturePts + opsPts + vivaPts,
      finalExamAccuracy: finalExam?.accuracyScore || 0,
      finalExamCritErrors: finalExam?.criticalErrorCount || 0,
      finalExamSubmitted: finalExam?.status === 'graded',
    };
  }, [assessment, caseWorks, literature, ops, trainerReview]);

  const { unlockedWeek, weekProgress } = computeWeekUnlockStatus(
    caseWorks,
    SYNTHETIC_CASES,
    Boolean(isTrainer && trainerUnlockAll),
    profile?.unlockedWeekOverride
  );
  const unreadReminderCount = reminders.filter((r) => r.status === 'unread').length;
  const totalLitCount = LITERATURE_ABSTRACTS.length;
  const screenedLitCount = LITERATURE_ABSTRACTS.filter(
    (a) => literature.screenings[a.id]?.decision && literature.screenings[a.id].decision !== 'unscreened'
  ).length;
  const adminBypass = Boolean(isTrainer && trainerUnlockAll);
  const week6Passed = Boolean(weekProgress[6]?.satisfied);
  const isProject2Unlocked = adminBypass || week6Passed;
  const isProject3Unlocked = adminBypass || (isProject2Unlocked && screenedLitCount >= totalLitCount);
  const project2LockReason =
    'Pass Week 6 in your 12-Week Task (ICSR Case Processing — 2 of 3 cases at 60%+ accuracy) to unlock Project 1.';
  const project3LockReason = !isProject2Unlocked
    ? 'Complete Week 6 of the 12-Week Task and screen all 12 short medical articles in Project 1 to unlock Project 2.'
    : `Screen all ${totalLitCount} short medical articles in Project 1 (${screenedLitCount}/${totalLitCount} done) to unlock Project 2.`;

  const isWeekUnlocked = useCallback(
    (weekNumber: number) => Boolean(weekProgress[weekNumber]?.unlocked ?? weekNumber <= unlockedWeek),
    [weekProgress, unlockedWeek]
  );

  const getNextUnlockedCaseId = useCallback(
    (afterCaseId?: string) => {
      const unlockedCases = SYNTHETIC_CASES.filter((c) => isWeekUnlocked(c.weekNumber));
      if (unlockedCases.length === 0) return SYNTHETIC_CASES[0].id;

      // Prioritize an un-passed case in the active (highest unlocked) week first
      const activeWeekNotPassed = unlockedCases.find(
        (c) =>
          c.weekNumber === unlockedWeek &&
          c.id !== afterCaseId &&
          !(
            caseWorks[c.id]?.status === 'graded' &&
            (caseWorks[c.id]?.accuracyScore ?? 0) >= MIN_PASS_ACCURACY_TO_UNLOCK
          )
      );
      if (activeWeekNotPassed) return activeWeekNotPassed.id;

      if (afterCaseId) {
        const idx = unlockedCases.findIndex((c) => c.id === afterCaseId);
        if (idx >= 0) {
          for (let i = idx + 1; i < unlockedCases.length; i++) {
            if (
              !(
                caseWorks[unlockedCases[i].id]?.status === 'graded' &&
                (caseWorks[unlockedCases[i].id]?.accuracyScore ?? 0) >= MIN_PASS_ACCURACY_TO_UNLOCK
              )
            ) {
              return unlockedCases[i].id;
            }
          }
          if (idx + 1 < unlockedCases.length) return unlockedCases[idx + 1].id;
        }
      }

      const nextUnpassed = unlockedCases.find(
        (c) =>
          !(
            caseWorks[c.id]?.status === 'graded' &&
            (caseWorks[c.id]?.accuracyScore ?? 0) >= MIN_PASS_ACCURACY_TO_UNLOCK
          )
      );
      return nextUnpassed ? nextUnpassed.id : unlockedCases[unlockedCases.length - 1].id;
    },
    [unlockedWeek, caseWorks, isWeekUnlocked]
  );

  return (
    <WorkspaceContext.Provider
      value={{
        loading,
        caseWorks,
        literature,
        ops,
        assessment,
        trainerReview,
        reminders,
        unreadReminderCount,
        markReminderRead,
        saveStatus,
        saveCaseWork,
        saveLiterature,
        saveOps,
        saveAssessment,
        promoteLitToCase,
        unlockedWeek,
        weekProgress,
        requiredCasesPerWeek: REQUIRED_CASES_PER_WEEK,
        minPassAccuracy: MIN_PASS_ACCURACY_TO_UNLOCK,
        trainerUnlockAll,
        setTrainerUnlockAll,
        isWeekUnlocked,
        screenedLitCount,
        totalLitCount,
        isProject2Unlocked,
        isProject3Unlocked,
        project2LockReason,
        project3LockReason,
        getNextUnlockedCaseId,
        computeWeightedProgress,
      }}
    >
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error('useWorkspace must be used within WorkspaceProvider');
  return ctx;
}
