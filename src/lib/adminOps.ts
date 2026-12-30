import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
  type DocumentReference,
} from 'firebase/firestore';
import { SYNTHETIC_CASES } from '../data/cases';
import { LITERATURE_ABSTRACTS } from '../data/literatureAndQuiz';
import { db, PRIMARY_ADMIN_EMAIL } from './firebase';
import {
  computeDaysInactive,
  computeWeekUnlockStatus,
  INACTIVITY_THRESHOLD_DAYS,
  MIN_PASS_ACCURACY_TO_UNLOCK,
  safeSerializeJson,
} from './pvEngine';
import type {
  ApprovalStatus,
  AuditLogRecord,
  CaseWorkRecord,
  RecommendationTag,
  ReminderRecord,
  TrainerRegistryEntry,
  TrainerReviewRecord,
  UserProfile,
} from '../types/pv';

export const MAX_SUPER_ADMINS = 2;

export interface CleanSlateSummary {
  users: number;
  caseWorkDocs: number;
  workspaceDocs: number;
  admins: number;
  superAdmins: number;
  trainerReviews: number;
  reminders: number;
}

export interface StaffActor {
  uid: string;
  name: string;
  role: 'admin';
  isSuperAdmin: boolean;
}

export interface StudentCohortRow {
  profile: UserProfile;
  caseCount: number;
  gradedCount: number;
  passedCount: number;
  unlockedWeek: number;
  stuckLabel: string;
  completionPct: number;
  finalExamScore: number | null;
  finalExamCrit: number | null;
  quizScore: number | null;
  quizSubmitted: boolean;
  screenedCount: number;
  opsCapaCount: number;
  opsQcCount: number;
  lastActiveIso: string;
  daysInactive: number;
  isInactive: boolean;
  review: TrainerReviewRecord | null;
  remindersSent: number;
  unreadReminders: number;
}

export const RECOMMENDATION_LABELS: Record<RecommendationTag, string> = {
  none: 'No Tag',
  placement_ready: 'Placement Ready',
  priority_followup: 'Priority Follow-Up',
  mentor_review: 'Mentor Review',
};

export const REMINDER_PRESETS: Record<ReminderRecord['category'], string[]> = {
  inactivity: [
    'Hi! We noticed you have been inactive for over 3 days on Arzon Vigilance Lab. Please log in today and complete your next active week case to stay on track with your cohort.',
    'Friendly reminder from Arzon Global: consistency builds drug safety mastery. Open your active week in the ICSR Workbench and submit at least 1 case today.',
  ],
  milestone: [
    'You are close to unlocking the next week! Pass one more case at ≥60% accuracy in your current week to unlock new clinical scenarios.',
    'Great progress! Once Week 6 is passed, Project 1 (12 Medical Articles) unlocks automatically.',
  ],
  feedback: [
    'Your mentor has posted updated feedback on your progress. Please check your Overview & Transcript tab and review the coaching notes.',
  ],
  general: [
    'Quick check-in from the Arzon Global training desk. Let us know if you need help with coding, seriousness criteria, or narrative structure.',
  ],
};

function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`;
}

export async function logAuditEvent(
  actor: StaffActor,
  action: string,
  detail: string,
  target?: { uid: string; name: string }
): Promise<void> {
  const id = makeId('aud');
  await setDoc(doc(db, 'auditLogs', id), {
    actorUid: actor.uid,
    actorName: actor.name.slice(0, 120),
    actorRole: 'admin',
    action: action.slice(0, 80),
    ...(target ? { targetUid: target.uid.slice(0, 128), targetName: target.name.slice(0, 120) } : {}),
    detail: detail.slice(0, 600),
    createdAt: serverTimestamp(),
  });
}

export async function approveUserProfile(
  actor: StaffActor,
  target: UserProfile,
  approveAs: 'student' | 'admin'
): Promise<void> {
  if (approveAs === 'admin') {
    if (!actor.isSuperAdmin) {
      throw new Error('Only Super Admins can approve new Admin accounts.');
    }
    await setDoc(doc(db, 'admins', target.uid), {
      uid: target.uid,
      email: target.email.slice(0, 160),
      fullName: target.fullName.slice(0, 120),
      assignedBy: actor.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await updateDoc(doc(db, 'users', target.uid), {
      role: 'admin',
      requestedRole: 'admin',
      approvalStatus: 'approved',
      approvedBy: actor.uid,
      updatedAt: serverTimestamp(),
    });
    await logAuditEvent(actor, 'APPROVE_ADMIN', `Approved Admin/Trainer profile for ${target.email}.`, {
      uid: target.uid,
      name: target.fullName,
    });
  } else {
    await updateDoc(doc(db, 'users', target.uid), {
      approvalStatus: 'approved',
      approvedBy: actor.uid,
      updatedAt: serverTimestamp(),
    });
    await logAuditEvent(actor, 'APPROVE_STUDENT', `Approved Student profile for ${target.email}.`, {
      uid: target.uid,
      name: target.fullName,
    });
  }
}

export async function rejectUserProfile(
  actor: StaffActor,
  target: UserProfile
): Promise<void> {
  if (target.requestedRole === 'admin' && !actor.isSuperAdmin) {
    throw new Error('Only Super Admins can reject Admin requests.');
  }
  await updateDoc(doc(db, 'users', target.uid), {
    approvalStatus: 'rejected',
    approvedBy: actor.uid,
    updatedAt: serverTimestamp(),
  });
  await logAuditEvent(actor, 'REJECT_PROFILE', `Rejected ${target.requestedRole || target.role} request for ${target.email}.`, {
    uid: target.uid,
    name: target.fullName,
  });
}

export async function assignSuperAdminSeat(
  actor: StaffActor,
  target: { uid: string; email: string; fullName: string },
  makeSuper: boolean
): Promise<void> {
  if (!actor.isSuperAdmin) {
    throw new Error('Only a Super Admin can manage Super Admin seats.');
  }
  if (!makeSuper && target.email.toLowerCase() === PRIMARY_ADMIN_EMAIL.toLowerCase()) {
    throw new Error('Primary Super Admin #1 cannot be removed.');
  }

  const cfgRef = doc(db, 'orgConfig', 'superAdmins');
  const cfgSnap = await getDoc(cfgRef);
  const currentUids: string[] = cfgSnap.exists() && Array.isArray(cfgSnap.data().uids)
    ? cfgSnap.data().uids.map(String)
    : [actor.uid];

  if (makeSuper) {
    const nextUids = Array.from(new Set([...currentUids, target.uid]));
    if (nextUids.length > MAX_SUPER_ADMINS) {
      throw new Error(`Maximum ${MAX_SUPER_ADMINS} Super Admins allowed. Remove Seat #2 first.`);
    }
    await setDoc(cfgRef, { uids: nextUids, updatedAt: serverTimestamp() });
    await setDoc(doc(db, 'superAdmins', target.uid), {
      uid: target.uid,
      email: target.email.slice(0, 160),
      fullName: target.fullName.slice(0, 120),
      assignedBy: actor.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await setDoc(doc(db, 'admins', target.uid), {
      uid: target.uid,
      email: target.email.slice(0, 160),
      fullName: target.fullName.slice(0, 120),
      assignedBy: actor.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await updateDoc(doc(db, 'users', target.uid), {
      role: 'admin',
      requestedRole: 'admin',
      isSuperAdmin: true,
      approvalStatus: 'approved',
      approvedBy: actor.uid,
      updatedAt: serverTimestamp(),
    });
    await logAuditEvent(actor, 'ASSIGN_SUPER_ADMIN', `Assigned Super Admin Seat #2 to ${target.email}.`, {
      uid: target.uid,
      name: target.fullName,
    });
  } else {
    const nextUids = currentUids.filter((id) => id !== target.uid);
    if (nextUids.length === 0) nextUids.push(actor.uid);
    await deleteDoc(doc(db, 'superAdmins', target.uid));
    await setDoc(cfgRef, { uids: nextUids, updatedAt: serverTimestamp() });
    await updateDoc(doc(db, 'users', target.uid), {
      isSuperAdmin: false,
      updatedAt: serverTimestamp(),
    });
    await logAuditEvent(actor, 'REMOVE_SUPER_ADMIN', `Removed Super Admin status from ${target.email}.`, {
      uid: target.uid,
      name: target.fullName,
    });
  }
}

export async function revokeAdminAccess(
  actor: StaffActor,
  target: { uid: string; email: string; fullName: string }
): Promise<void> {
  if (!actor.isSuperAdmin) throw new Error('Only Super Admins can revoke Admin accounts.');
  if (target.email.toLowerCase() === PRIMARY_ADMIN_EMAIL.toLowerCase()) {
    throw new Error('Primary Super Admin cannot be revoked.');
  }
  await deleteDoc(doc(db, 'superAdmins', target.uid)).catch(() => {});
  const cfgRef = doc(db, 'orgConfig', 'superAdmins');
  const cfgSnap = await getDoc(cfgRef).catch(() => null);
  if (cfgSnap?.exists() && Array.isArray(cfgSnap.data().uids)) {
    const nextUids = cfgSnap.data().uids.map(String).filter((id: string) => id !== target.uid);
    if (nextUids.length === 0) nextUids.push(actor.uid);
    await setDoc(cfgRef, { uids: nextUids, updatedAt: serverTimestamp() });
  }
  await deleteDoc(doc(db, 'admins', target.uid));
  await updateDoc(doc(db, 'users', target.uid), {
    role: 'student',
    requestedRole: 'student',
    isSuperAdmin: false,
    approvalStatus: 'approved',
    updatedAt: serverTimestamp(),
  });
  await logAuditEvent(actor, 'REVOKE_ADMIN', `Moved ${target.email} from Admin to Student category.`, {
    uid: target.uid,
    name: target.fullName,
  });
}

export async function switchAccountCategory(
  actor: StaffActor,
  target: UserProfile,
  nextRole: 'student' | 'admin'
): Promise<void> {
  if (!actor.isSuperAdmin) {
    throw new Error('Only the Super Admin can change an account category.');
  }
  if (target.email.toLowerCase() === PRIMARY_ADMIN_EMAIL.toLowerCase()) {
    throw new Error('Primary Super Admin account category cannot be changed.');
  }
  if (nextRole === 'admin') {
    await setDoc(doc(db, 'admins', target.uid), {
      uid: target.uid,
      email: target.email.slice(0, 160),
      fullName: target.fullName.slice(0, 120),
      assignedBy: actor.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await updateDoc(doc(db, 'users', target.uid), {
      role: 'admin',
      requestedRole: 'admin',
      approvalStatus: 'approved',
      approvedBy: actor.uid,
      updatedAt: serverTimestamp(),
    });
    await logAuditEvent(
      actor,
      'SWITCH_CATEGORY_ADMIN',
      `Switched ${target.email} from Student category to Admin category (Super Admin override).`,
      { uid: target.uid, name: target.fullName }
    );
  } else {
    await revokeAdminAccess(actor, {
      uid: target.uid,
      email: target.email,
      fullName: target.fullName,
    });
  }
}

export async function sendStudentReminder(params: {
  actor: StaffActor;
  studentUid: string;
  studentName: string;
  category: ReminderRecord['category'];
  message: string;
}): Promise<ReminderRecord> {
  const id = makeId('rem');
  const cleanMsg = params.message.trim().slice(0, 1000);
  await setDoc(doc(db, 'reminders', id), {
    studentUid: params.studentUid,
    senderUid: params.actor.uid,
    senderName: params.actor.name.slice(0, 120),
    senderRole: 'admin',
    category: params.category,
    message: cleanMsg,
    status: 'unread',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  await logAuditEvent(
    params.actor,
    'SEND_REMINDER',
    `Sent ${params.category} reminder: "${cleanMsg.slice(0, 140)}${cleanMsg.length > 140 ? '...' : ''}"`,
    { uid: params.studentUid, name: params.studentName }
  );
  return {
    id,
    studentUid: params.studentUid,
    senderUid: params.actor.uid,
    senderName: params.actor.name,
    senderRole: 'admin',
    category: params.category,
    message: cleanMsg,
    status: 'unread',
    createdAtIso: new Date().toISOString(),
  };
}

export async function overrideStudentWeek(
  actor: StaffActor,
  studentUid: string,
  studentName: string,
  maxWeek: number
): Promise<void> {
  const clamped = Math.max(0, Math.min(12, Math.floor(maxWeek)));
  await updateDoc(doc(db, 'users', studentUid), {
    unlockedWeekOverride: clamped,
    updatedAt: serverTimestamp(),
  });
  await logAuditEvent(
    actor,
    'OVERRIDE_WEEK_UNLOCK',
    clamped === 0
      ? 'Cleared manual week unlock override (returned to sequential rule).'
      : `Granted manual unlock through Week ${clamped}${clamped >= 6 ? ' (also unlocks Project 1)' : ''}.`,
    { uid: studentUid, name: studentName }
  );
}

export async function updateStudentCohort(
  actor: StaffActor,
  studentUid: string,
  studentName: string,
  cohort: string
): Promise<void> {
  const cleanCohort = cohort.trim().slice(0, 60);
  await updateDoc(doc(db, 'users', studentUid), {
    cohort: cleanCohort,
    updatedAt: serverTimestamp(),
  });
  await logAuditEvent(actor, 'UPDATE_COHORT', `Reassigned cohort to "${cleanCohort}".`, {
    uid: studentUid,
    name: studentName,
  });
}

export async function updateStudentRecommendation(
  actor: StaffActor,
  studentUid: string,
  studentName: string,
  tag: RecommendationTag,
  leadershipNote?: string
): Promise<void> {
  const patch: Record<string, unknown> = {
    recommendationTag: tag,
    updatedAt: serverTimestamp(),
  };
  if (typeof leadershipNote === 'string') {
    patch.leadershipNote = leadershipNote.trim().slice(0, 1000);
  }
  await updateDoc(doc(db, 'users', studentUid), patch);
  await logAuditEvent(
    actor,
    'SET_RECOMMENDATION',
    `Updated recommendation tag to ${RECOMMENDATION_LABELS[tag]}.`,
    { uid: studentUid, name: studentName }
  );
}

export async function resetStudentFinalExam(
  actor: StaffActor,
  studentUid: string,
  studentName: string
): Promise<void> {
  await deleteDoc(doc(db, `users/${studentUid}/caseWork`, 'PV-FINAL-EXAM'));
  await logAuditEvent(
    actor,
    'RESET_FINAL_EXAM',
    'Cleared graded Final Exam record so learner can re-attempt Week 12 assessment.',
    { uid: studentUid, name: studentName }
  );
}

export async function resetStudentQuizAttempt(
  actor: StaffActor,
  studentUid: string,
  studentName: string
): Promise<void> {
  const ref = doc(db, `users/${studentUid}/workspace`, 'assessment');
  const snap = await getDoc(ref);
  if (snap.exists()) {
    let parsed: Record<string, unknown> = {};
    try {
      parsed = JSON.parse(String(snap.data().payloadJson || '{}'));
    } catch {
      parsed = {};
    }
    const nextPayload = {
      ...parsed,
      quizAnswers: {},
      quizSubmitted: false,
      quizScore: 0,
    };
    await updateDoc(ref, {
      quizScore: 0,
      payloadJson: safeSerializeJson(nextPayload, 39500),
      updatedAt: serverTimestamp(),
    });
  }
  await logAuditEvent(
    actor,
    'RESET_TIMED_QUIZ',
    'Reset learner timed quiz status for a fresh attempt.',
    { uid: studentUid, name: studentName }
  );
}

export async function loadCohortMonitoringData(isSuperAdmin: boolean): Promise<{
  rows: StudentCohortRow[];
  pendingStudents: UserProfile[];
  pendingAdmins: UserProfile[];
  admins: TrainerRegistryEntry[];
  superAdmins: TrainerRegistryEntry[];
  auditLogs: AuditLogRecord[];
}> {
  const [usersSnap, remindersSnap, reviewsSnap, adminsSnap, superAdminsSnap, auditSnap] = await Promise.all([
    getDocs(query(collection(db, 'users'), limit(1000))),
    getDocs(query(collection(db, 'reminders'), limit(1000))).catch(() => null),
    getDocs(query(collection(db, 'trainerReviews'), limit(1000))).catch(() => null),
    getDocs(query(collection(db, 'admins'), limit(100))).catch(() => null),
    getDocs(query(collection(db, 'superAdmins'), limit(10))).catch(() => null),
    isSuperAdmin ? getDocs(query(collection(db, 'auditLogs'), limit(200))).catch(() => null) : Promise.resolve(null),
  ]);

  const remindersByStudent: Record<string, { total: number; unread: number }> = {};
  remindersSnap?.forEach((d) => {
    const r = d.data();
    const sUid = String(r.studentUid || '');
    const status = r.status === 'read' ? 'read' : 'unread';
    remindersByStudent[sUid] = remindersByStudent[sUid] || { total: 0, unread: 0 };
    remindersByStudent[sUid].total += 1;
    if (status === 'unread') remindersByStudent[sUid].unread += 1;
  });

  const reviewsMap: Record<string, TrainerReviewRecord> = {};
  reviewsSnap?.forEach((d) => {
    const r = d.data();
    reviewsMap[d.id] = {
      studentUid: String(r.studentUid || d.id),
      trainerUid: String(r.trainerUid || ''),
      vivaScore: Number(r.vivaScore || 0),
      notes: String(r.notes || ''),
      completionStatus: r.completionStatus || 'in_progress',
      updatedAt: r.updatedAt?.toDate?.()?.toISOString?.() || undefined,
    };
  });

  const pendingStudents: UserProfile[] = [];
  const pendingAdmins: UserProfile[] = [];
  const rows: StudentCohortRow[] = [];

  const USER_BATCH_SIZE = 25;
  for (let i = 0; i < usersSnap.docs.length; i += USER_BATCH_SIZE) {
    const batchDocs = usersSnap.docs.slice(i, i + USER_BATCH_SIZE);
    await Promise.all(
      batchDocs.map(async (uDoc) => {
      const d = uDoc.data();
      const createdAtIso = d.createdAt?.toDate?.()?.toISOString?.() || undefined;
      const updatedAtIso = d.updatedAt?.toDate?.()?.toISOString?.() || createdAtIso;
      const lastActiveAtIso = d.lastActiveAt?.toDate?.()?.toISOString?.() || updatedAtIso;
      const storedRole = d.role === 'admin' || d.role === 'trainer' ? 'admin' : 'student';
      const requestedRole = d.requestedRole === 'admin' || storedRole === 'admin' ? 'admin' : 'student';
      const approvalStatus: ApprovalStatus = (d.approvalStatus as ApprovalStatus) || 'approved';

      const profile: UserProfile = {
        uid: uDoc.id,
        fullName: String(d.fullName || 'Learner'),
        email: String(d.email || ''),
        mobileNumber: d.mobileNumber ? String(d.mobileNumber) : undefined,
        role: storedRole,
        requestedRole,
        isSuperAdmin: Boolean(d.isSuperAdmin) || String(d.email || '').toLowerCase() === PRIMARY_ADMIN_EMAIL.toLowerCase(),
        approvalStatus,
        approvedBy: d.approvedBy ? String(d.approvedBy) : undefined,
        departmentTitle: d.departmentTitle ? String(d.departmentTitle) : undefined,
        degree: d.degree || 'B.Pharm',
        collegeName: d.collegeName ? String(d.collegeName) : undefined,
        graduationYear: d.graduationYear ? String(d.graduationYear) : undefined,
        city: d.city ? String(d.city) : undefined,
        cohort: String(d.cohort || ''),
        targetRole: String(d.targetRole || ''),
        onboardingComplete: Boolean(d.onboardingComplete),
        createdAtIso,
        updatedAtIso,
        lastActiveAtIso,
        unlockedWeekOverride:
          typeof d.unlockedWeekOverride === 'number' ? d.unlockedWeekOverride : undefined,
        recommendationTag: (d.recommendationTag as RecommendationTag) || 'none',
        leadershipNote: d.leadershipNote ? String(d.leadershipNote) : undefined,
      };

      if (approvalStatus === 'pending') {
        if (requestedRole === 'admin') pendingAdmins.push(profile);
        else pendingStudents.push(profile);
      }

      const [cwSnap, asmSnap, litSnap, opsSnap] = await Promise.all([
        getDocs(query(collection(db, `users/${uDoc.id}/caseWork`), limit(60))),
        getDoc(doc(db, `users/${uDoc.id}/workspace`, 'assessment')),
        getDoc(doc(db, `users/${uDoc.id}/workspace`, 'literature')),
        getDoc(doc(db, `users/${uDoc.id}/workspace`, 'ops')),
      ]);

      const cwMap: Record<string, CaseWorkRecord> = {};
      let gradedCount = 0;
      let passedCount = 0;
      let finalExamScore: number | null = null;
      let finalExamCrit: number | null = null;

      cwSnap.forEach((c) => {
        const cd = c.data();
        const status = (cd.status || 'draft') as CaseWorkRecord['status'];
        const acc = Number(cd.accuracyScore || 0);
        const crit = Number(cd.criticalErrorCount || 0);
        cwMap[c.id] = {
          caseId: c.id,
          ownerId: uDoc.id,
          status,
          isFinalExam: Boolean(cd.isFinalExam),
          accuracyScore: acc,
          criticalErrorCount: crit,
          payload: {} as CaseWorkRecord['payload'],
        };
        if (c.id === 'PV-FINAL-EXAM' && status === 'graded') {
          finalExamScore = acc;
          finalExamCrit = crit;
        } else if (c.id !== 'PV-FINAL-EXAM' && status === 'graded') {
          gradedCount += 1;
          if (acc >= MIN_PASS_ACCURACY_TO_UNLOCK) passedCount += 1;
        }
      });

      const { unlockedWeek, weekProgress } = computeWeekUnlockStatus(
        cwMap,
        SYNTHETIC_CASES,
        false,
        profile.unlockedWeekOverride
      );

      const screenedCount = litSnap.exists() ? Number(litSnap.data().screenedCount || 0) : 0;
      const opsCapaCount = opsSnap.exists() ? Number(opsSnap.data().capaCount || 0) : 0;
      const opsQcCount = opsSnap.exists() ? Number(opsSnap.data().qcCount || 0) : 0;

      const activeWeekInfo = weekProgress[unlockedWeek];
      let stuckLabel = '12-Week Task & 2 Projects completed';
      if (approvalStatus === 'pending') {
        stuckLabel = 'Waiting for approval';
      } else if (reviewsMap[uDoc.id]?.completionStatus === 'completed') {
        stuckLabel = 'Completed & Signed Off';
      } else if (weekProgress[6]?.satisfied && screenedCount < LITERATURE_ABSTRACTS.length) {
        stuckLabel = `Project 1 · ${screenedCount}/${LITERATURE_ABSTRACTS.length} articles`;
      } else if (unlockedWeek === 12 && finalExamScore === null) {
        stuckLabel = 'Final Exam pending (Week 12)';
      } else if (activeWeekInfo && !activeWeekInfo.satisfied) {
        stuckLabel =
          activeWeekInfo.graded === 0
            ? `12-Wk Task W${unlockedWeek} · Not started`
            : `12-Wk Task W${unlockedWeek} · ${activeWeekInfo.passed}/${activeWeekInfo.required} passed`;
      }

      const quizScore = asmSnap.exists() ? Number(asmSnap.data().quizScore || 0) : null;
      let quizSubmitted = false;
      let vivaSelfChecked = 0;
      if (asmSnap.exists()) {
        try {
          const parsedAsm = JSON.parse(String(asmSnap.data().payloadJson || '{}'));
          quizSubmitted = Boolean(parsedAsm.quizSubmitted);
          if (parsedAsm.vivaSelfChecks && typeof parsedAsm.vivaSelfChecks === 'object') {
            vivaSelfChecked = Object.values(parsedAsm.vivaSelfChecks).filter(Boolean).length;
          }
        } catch {
          quizSubmitted = false;
        }
      }

      // Align with WorkspaceContext.computeWeightedProgress (15% Knowledge + 35% ICSR + 15% Lit + 20% Ops + 15% Viva)
      const knowledgePts = quizSubmitted ? Math.round(((quizScore || 0) / 100) * 15) : 0;
      const gradedPracticeList = Object.values(cwMap).filter(
        (cw) => !cw.isFinalExam && cw.status === 'graded'
      );
      const avgPractice =
        gradedPracticeList.length > 0
          ? gradedPracticeList.reduce((acc, c) => acc + c.accuracyScore, 0) / gradedPracticeList.length
          : 0;
      const coverageBonus = Math.min(1, gradedPracticeList.length / 3);
      const icsrRaw =
        finalExamScore !== null
          ? avgPractice * 0.5 + finalExamScore * 0.5
          : avgPractice * coverageBonus;
      const icsrPts = Math.min(35, Math.round((icsrRaw / 100) * 35));
      const litPts = Math.min(15, Math.round((screenedCount / Math.max(1, LITERATURE_ABSTRACTS.length)) * 15));
      const opsPts = opsSnap.exists()
        ? Math.min(20, Math.round((Math.min(1, opsCapaCount / 2) * 0.5 + (opsQcCount > 0 ? 0.5 : 0)) * 20))
        : 0;
      const vivaPts = reviewsMap[uDoc.id]
        ? Math.min(15, Math.round(reviewsMap[uDoc.id].vivaScore))
        : Math.min(12, Math.round((vivaSelfChecked / 8) * 10));
      const completionPct = Math.min(100, knowledgePts + icsrPts + litPts + opsPts + vivaPts);

      const effectiveLastActive = lastActiveAtIso || createdAtIso || new Date().toISOString();
      const daysInactive = computeDaysInactive(effectiveLastActive);
      const isInactive =
        profile.role === 'student' &&
        approvalStatus === 'approved' &&
        reviewsMap[uDoc.id]?.completionStatus !== 'completed' &&
        daysInactive >= INACTIVITY_THRESHOLD_DAYS;

      rows.push({
        profile,
        caseCount: cwSnap.size,
        gradedCount,
        passedCount,
        unlockedWeek,
        stuckLabel,
        completionPct,
        finalExamScore,
        finalExamCrit,
        quizScore: quizSubmitted ? quizScore : null,
        quizSubmitted,
        screenedCount,
        opsCapaCount,
        opsQcCount,
        lastActiveIso: effectiveLastActive,
        daysInactive,
        isInactive,
        review: reviewsMap[uDoc.id] || null,
        remindersSent: remindersByStudent[uDoc.id]?.total || 0,
        unreadReminders: remindersByStudent[uDoc.id]?.unread || 0,
      });
      })
    );
  }

  rows.sort((a, b) => {
    if (a.isInactive !== b.isInactive) return a.isInactive ? -1 : 1;
    if (b.daysInactive !== a.daysInactive) return b.daysInactive - a.daysInactive;
    return a.profile.fullName.localeCompare(b.profile.fullName);
  });

  const admins: TrainerRegistryEntry[] = [];
  adminsSnap?.forEach((d) => {
    const t = d.data();
    admins.push({
      uid: d.id,
      email: String(t.email || ''),
      fullName: String(t.fullName || ''),
      assignedBy: String(t.assignedBy || ''),
      createdAtIso: t.createdAt?.toDate?.()?.toISOString?.() || undefined,
    });
  });

  const superAdmins: TrainerRegistryEntry[] = [];
  superAdminsSnap?.forEach((d) => {
    const t = d.data();
    superAdmins.push({
      uid: d.id,
      email: String(t.email || ''),
      fullName: String(t.fullName || ''),
      assignedBy: String(t.assignedBy || ''),
      createdAtIso: t.createdAt?.toDate?.()?.toISOString?.() || undefined,
    });
  });

  const auditLogs: AuditLogRecord[] = [];
  auditSnap?.forEach((d) => {
    const a = d.data();
    auditLogs.push({
      id: d.id,
      actorUid: String(a.actorUid || ''),
      actorName: String(a.actorName || ''),
      actorRole: 'admin',
      action: String(a.action || ''),
      targetUid: a.targetUid ? String(a.targetUid) : undefined,
      targetName: a.targetName ? String(a.targetName) : undefined,
      detail: String(a.detail || ''),
      createdAtIso: a.createdAt?.toDate?.()?.toISOString?.() || undefined,
    });
  });
  auditLogs.sort((a, b) => (b.createdAtIso || '').localeCompare(a.createdAtIso || ''));

  return { rows, pendingStudents, pendingAdmins, admins, superAdmins, auditLogs };
}

async function commitBatchDeletes(refs: DocumentReference[]): Promise<void> {
  const CHUNK_SIZE = 400;
  for (let i = 0; i < refs.length; i += CHUNK_SIZE) {
    const batch = writeBatch(db);
    const slice = refs.slice(i, i + CHUNK_SIZE);
    for (const ref of slice) {
      batch.delete(ref);
    }
    await batch.commit();
  }
}

async function collectCleanSlateRefs(actor: StaffActor): Promise<{
  summary: CleanSlateSummary;
  childRefs: DocumentReference[];
  topLevelRefs: DocumentReference[];
}> {
  if (!actor.isSuperAdmin) {
    throw new Error('Only the Super Admin can run a Clean Slate Reset.');
  }

  const primaryLower = PRIMARY_ADMIN_EMAIL.toLowerCase();
  const [usersSnap, adminsSnap, saSnap, reviewsSnap, remindersSnap] = await Promise.all([
    getDocs(query(collection(db, 'users'), limit(1000))),
    getDocs(query(collection(db, 'admins'), limit(200))),
    getDocs(query(collection(db, 'superAdmins'), limit(20))),
    getDocs(query(collection(db, 'trainerReviews'), limit(1000))),
    getDocs(query(collection(db, 'reminders'), limit(1000))),
  ]);

  const childRefs: DocumentReference[] = [];
  const topLevelRefs: DocumentReference[] = [];
  const summary: CleanSlateSummary = {
    users: 0,
    caseWorkDocs: 0,
    workspaceDocs: 0,
    admins: 0,
    superAdmins: 0,
    trainerReviews: 0,
    reminders: 0,
  };

  const targetUserDocs = usersSnap.docs.filter(
    (d) => String(d.data().email || '').toLowerCase() !== primaryLower
  );

  const CLEAN_BATCH_SIZE = 25;
  for (let i = 0; i < targetUserDocs.length; i += CLEAN_BATCH_SIZE) {
    const batch = targetUserDocs.slice(i, i + CLEAN_BATCH_SIZE);
    await Promise.all(
      batch.map(async (uDoc) => {
        summary.users += 1;
        topLevelRefs.push(uDoc.ref);
        const [cwSnap, wsSnap] = await Promise.all([
          getDocs(query(collection(db, `users/${uDoc.id}/caseWork`), limit(200))),
          getDocs(query(collection(db, `users/${uDoc.id}/workspace`), limit(50))),
        ]);
        cwSnap.forEach((c) => {
          summary.caseWorkDocs += 1;
          childRefs.push(c.ref);
        });
        wsSnap.forEach((w) => {
          summary.workspaceDocs += 1;
          childRefs.push(w.ref);
        });
      })
    );
  }

  adminsSnap.forEach((d) => {
    if (String(d.data().email || '').toLowerCase() !== primaryLower) {
      summary.admins += 1;
      topLevelRefs.push(d.ref);
    }
  });

  saSnap.forEach((d) => {
    if (String(d.data().email || '').toLowerCase() !== primaryLower) {
      summary.superAdmins += 1;
      topLevelRefs.push(d.ref);
    }
  });

  reviewsSnap.forEach((d) => {
    summary.trainerReviews += 1;
    topLevelRefs.push(d.ref);
  });

  remindersSnap.forEach((d) => {
    summary.reminders += 1;
    topLevelRefs.push(d.ref);
  });

  return { summary, childRefs, topLevelRefs };
}

export async function previewCleanSlateCounts(actor: StaffActor): Promise<CleanSlateSummary> {
  const { summary } = await collectCleanSlateRefs(actor);
  return summary;
}

export async function runCleanSlateReset(actor: StaffActor): Promise<CleanSlateSummary> {
  const { summary, childRefs, topLevelRefs } = await collectCleanSlateRefs(actor);

  // Delete nested subcollections first, then top-level documents
  if (childRefs.length > 0) {
    await commitBatchDeletes(childRefs);
  }
  if (topLevelRefs.length > 0) {
    await commitBatchDeletes(topLevelRefs);
  }

  // Ensure Primary Super Admin remains the sole seat holder in orgConfig/superAdmins
  await setDoc(doc(db, 'orgConfig', 'superAdmins'), {
    uids: [actor.uid],
    updatedAt: serverTimestamp(),
  });

  await logAuditEvent(
    actor,
    'CLEAN_SLATE_RESET',
    `Cleared ${summary.users} non-primary user(s), ${summary.caseWorkDocs} case doc(s), ${summary.workspaceDocs} workspace doc(s), ${summary.admins} admin(s), ${summary.superAdmins} seat #2 record(s), ${summary.trainerReviews} review(s), and ${summary.reminders} reminder(s). Primary Super Admin preserved.`
  );

  return summary;
}
