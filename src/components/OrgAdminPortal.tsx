import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  Bell,
  CheckCircle2,
  ClipboardCheck,
  FileDown,
  GraduationCap,
  History,
  Mail,
  MapPin,
  Phone,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Send,
  Shield,
  Trash2,
  Unlock,
  UserCheck,
  UserCog,
  X,
} from 'lucide-react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { useAuth } from '../contexts/AuthContext';
import {
  approveUserProfile,
  assignSuperAdminSeat,
  loadCohortMonitoringData,
  MAX_SUPER_ADMINS,
  overrideStudentWeek,
  previewCleanSlateCounts,
  RECOMMENDATION_LABELS,
  rejectUserProfile,
  REMINDER_PRESETS,
  resetStudentFinalExam,
  resetStudentQuizAttempt,
  revokeAdminAccess,
  runCleanSlateReset,
  sendStudentReminder,
  switchAccountCategory,
  updateStudentCohort,
  updateStudentRecommendation,
  type CleanSlateSummary,
  type StaffActor,
  type StudentCohortRow,
} from '../lib/adminOps';
import { db, PRIMARY_ADMIN_EMAIL } from '../lib/firebase';
import { INACTIVITY_THRESHOLD_DAYS } from '../lib/pvEngine';
import type {
  AuditLogRecord,
  RecommendationTag,
  ReminderRecord,
  TrainerRegistryEntry,
  UserProfile,
} from '../types/pv';

type AdminTab = 'approvals' | 'students' | 'team' | 'audit';
type RosterFilter = 'all' | 'inactive' | 'recommended' | 'completed';

export function OrgAdminPortal() {
  const { firebaseUser, profile, isOrgAdmin, isSuperAdmin } = useAuth();
  const [tab, setTab] = useState<AdminTab>('students');
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState<StudentCohortRow[]>([]);
  const [pendingStudents, setPendingStudents] = useState<UserProfile[]>([]);
  const [pendingAdmins, setPendingAdmins] = useState<UserProfile[]>([]);
  const [admins, setAdmins] = useState<TrainerRegistryEntry[]>([]);
  const [superAdmins, setSuperAdmins] = useState<TrainerRegistryEntry[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([]);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<RosterFilter>('all');
  const [selectedUid, setSelectedUid] = useState('');
  const [toast, setToast] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [busy, setBusy] = useState(false);

  // Inactivity Popup Alert state
  const [alertPopupOpen, setAlertPopupOpen] = useState(false);
  const [alertDismissed, setAlertDismissed] = useState(false);

  // Merged Mentoring (Viva) + Admin Override form state
  const [vivaScore, setVivaScore] = useState(12);
  const [vivaNotes, setVivaNotes] = useState('');
  const [completionStatus, setCompletionStatus] = useState<'in_progress' | 'reassessment_needed' | 'completed'>('in_progress');
  const [reminderCategory, setReminderCategory] = useState<ReminderRecord['category']>('inactivity');
  const [reminderMsg, setReminderMsg] = useState(REMINDER_PRESETS.inactivity[0]);
  const [overrideWeekInput, setOverrideWeekInput] = useState<number>(0);
  const [cohortInput, setCohortInput] = useState('');
  const [recTag, setRecTag] = useState<RecommendationTag>('none');
  const [leadershipNote, setLeadershipNote] = useState('');

  // Reset / category switch confirmation modal
  const [confirmAction, setConfirmAction] = useState<null | 'reset_exam' | 'reset_quiz' | 'promote_admin'>(null);

  // Super-Admin-only Clean Slate Reset modal
  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [resetPreview, setResetPreview] = useState<CleanSlateSummary | null>(null);
  const [resetPreviewLoading, setResetPreviewLoading] = useState(false);
  const [resetConfirmText, setResetConfirmText] = useState('');

  const actor: StaffActor | null = useMemo(() => {
    if (!firebaseUser) return null;
    return {
      uid: firebaseUser.uid,
      name: profile?.fullName || firebaseUser.email || 'Admin',
      role: 'admin',
      isSuperAdmin,
    };
  }, [firebaseUser, profile?.fullName, isSuperAdmin]);

  const showToast = (msg: string) => {
    setToast(msg);
    setErrorMsg('');
    window.setTimeout(() => setToast((prev) => (prev === msg ? '' : prev)), 3500);
  };

  const refresh = useCallback(async () => {
    if (!isOrgAdmin) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMsg('');
    try {
      const data = await loadCohortMonitoringData(isSuperAdmin);
      setRows(data.rows);
      setPendingStudents(data.pendingStudents);
      setPendingAdmins(data.pendingAdmins);
      setAdmins(data.admins);
      setSuperAdmins(data.superAdmins);
      setAuditLogs(data.auditLogs);
      if (data.rows.length > 0 && !selectedUid) {
        const firstStudent = data.rows.find((r) => r.profile.role === 'student') || data.rows[0];
        setSelectedUid(firstStudent.profile.uid);
      }
      if (data.rows.some((r) => r.isInactive) && !alertDismissed) {
        setAlertPopupOpen(true);
      }
      // Surface Approvals Queue first if there are pending requests on initial load
      if (loading && (data.pendingStudents.length > 0 || (isSuperAdmin && data.pendingAdmins.length > 0))) {
        setTab('approvals');
      }
    } catch (err) {
      console.error(err);
      setErrorMsg('Could not load admin portal records. Verify Firestore rules are deployed.');
    } finally {
      setLoading(false);
    }
  }, [isOrgAdmin, isSuperAdmin, selectedUid, alertDismissed, loading]);

  useEffect(() => {
    refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOrgAdmin, isSuperAdmin]);

  const studentRows = useMemo(
    () => rows.filter((r) => r.profile.role === 'student' && (r.profile.approvalStatus || 'approved') === 'approved'),
    [rows]
  );
  const active = rows.find((r) => r.profile.uid === selectedUid) || null;

  useEffect(() => {
    if (!active) return;
    setVivaScore(active.review?.vivaScore ?? 12);
    setVivaNotes(active.review?.notes ?? '');
    setCompletionStatus(active.review?.completionStatus ?? 'in_progress');
    setOverrideWeekInput(active.profile.unlockedWeekOverride || 0);
    setCohortInput(active.profile.cohort || '');
    setRecTag(active.profile.recommendationTag || 'none');
    setLeadershipNote(active.profile.leadershipNote || '');
    const defaultCat: ReminderRecord['category'] = active.isInactive ? 'inactivity' : 'milestone';
    setReminderCategory(defaultCat);
    setReminderMsg(REMINDER_PRESETS[defaultCat][0]);
  }, [active?.profile.uid]); // eslint-disable-line react-hooks/exhaustive-deps

  const inactiveRows = useMemo(() => studentRows.filter((r) => r.isInactive), [studentRows]);
  const completedCount = useMemo(
    () => studentRows.filter((r) => r.review?.completionStatus === 'completed').length,
    [studentRows]
  );
  const recommendedCount = useMemo(
    () => studentRows.filter((r) => r.profile.recommendationTag && r.profile.recommendationTag !== 'none').length,
    [studentRows]
  );
  const totalPendingCount = pendingStudents.length + (isSuperAdmin ? pendingAdmins.length : 0);

  // Track exact Super Admin seats occupied (primary email counts as seat #1)
  const effectiveSuperAdminCount = useMemo(() => {
    const uids = new Set<string>(superAdmins.map((s) => s.uid));
    const primaryRow = rows.find((r) => r.profile.email.toLowerCase() === PRIMARY_ADMIN_EMAIL.toLowerCase());
    if (primaryRow) uids.add(primaryRow.profile.uid);
    return Math.max(1, uids.size);
  }, [superAdmins, rows]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return studentRows.filter((r) => {
      if (filter === 'inactive' && !r.isInactive) return false;
      if (filter === 'recommended' && (!r.profile.recommendationTag || r.profile.recommendationTag === 'none')) return false;
      if (filter === 'completed' && r.review?.completionStatus !== 'completed') return false;
      if (!q) return true;
      return (
        r.profile.fullName.toLowerCase().includes(q) ||
        r.profile.email.toLowerCase().includes(q) ||
        (r.profile.mobileNumber || '').toLowerCase().includes(q) ||
        (r.profile.collegeName || '').toLowerCase().includes(q) ||
        (r.profile.city || '').toLowerCase().includes(q) ||
        (r.profile.graduationYear || '').toLowerCase().includes(q) ||
        r.profile.cohort.toLowerCase().includes(q) ||
        r.stuckLabel.toLowerCase().includes(q)
      );
    });
  }, [studentRows, search, filter]);

  const handleExportContactsCsv = () => {
    const csvCell = (val: string | number | undefined | null) => {
      const s = String(val ?? '');
      // Prevent spreadsheet formula execution on untrusted strings
      const safe = /^[=@\t\r]/.test(s) ? `'${s}` : s;
      return `"${safe.replace(/"/g, '""')}"`;
    };
    const header = [
      'Full Name',
      'Email',
      'Mobile Number',
      'Category',
      'Degree',
      'Graduation Year',
      'College / University',
      'City',
      'Cohort',
      'Target Role',
      'Approval Status',
      'Progress (%)',
      'Passed Cases',
      'Last Active',
    ];
    const exportRows = [
      ...pendingStudents.map((u) => [
        u.fullName,
        u.email,
        u.mobileNumber || '',
        'Student',
        u.degree,
        u.graduationYear || '',
        u.collegeName || '',
        u.city || '',
        u.cohort,
        u.targetRole,
        'Pending Approval',
        0,
        0,
        u.createdAtIso ? u.createdAtIso.slice(0, 10) : '',
      ]),
      ...studentRows.map((r) => [
        r.profile.fullName,
        r.profile.email,
        r.profile.mobileNumber || '',
        'Student',
        r.profile.degree,
        r.profile.graduationYear || '',
        r.profile.collegeName || '',
        r.profile.city || '',
        r.profile.cohort,
        r.profile.targetRole,
        r.review?.completionStatus || 'Approved',
        r.completionPct,
        r.passedCount,
        r.lastActiveIso ? r.lastActiveIso.slice(0, 10) : '',
      ]),
    ];
    const csv = [header, ...exportRows]
      .map((line) => line.map(csvCell).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `arzon_vigilance_lab_students_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Exported ${exportRows.length} student contact record${exportRows.length === 1 ? '' : 's'} (CSV)`);
  };

  const handleApprove = async (target: UserProfile, approveAs: 'student' | 'admin') => {
    if (!actor) return;
    setBusy(true);
    try {
      await approveUserProfile(actor, target, approveAs);
      showToast(`Approved ${target.fullName} as ${approveAs === 'admin' ? 'Admin (incl. Trainer)' : 'Student'}`);
      await refresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to approve request.');
    } finally {
      setBusy(false);
    }
  };

  const handleReject = async (target: UserProfile) => {
    if (!actor) return;
    setBusy(true);
    try {
      await rejectUserProfile(actor, target);
      showToast(`Declined request for ${target.fullName}`);
      await refresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to decline request.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveVivaAndNotes = async () => {
    if (!firebaseUser || !actor || !active) return;
    setBusy(true);
    try {
      await setDoc(doc(db, 'trainerReviews', active.profile.uid), {
        studentUid: active.profile.uid,
        trainerUid: firebaseUser.uid,
        vivaScore: Math.max(0, Math.min(15, Number(vivaScore))),
        notes: vivaNotes.slice(0, 4000),
        completionStatus,
        updatedAt: serverTimestamp(),
      });
      await updateStudentRecommendation(actor, active.profile.uid, active.profile.fullName, recTag, leadershipNote);
      if (cohortInput.trim() && cohortInput.trim() !== active.profile.cohort) {
        await updateStudentCohort(actor, active.profile.uid, active.profile.fullName, cohortInput);
      }
      showToast(`Saved viva evaluation & updates for ${active.profile.fullName}`);
      await refresh();
    } catch (err) {
      console.error(err);
      setErrorMsg('Failed to save evaluation.');
    } finally {
      setBusy(false);
    }
  };

  const handleQuickReminder = async (target: StudentCohortRow, customText?: string) => {
    if (!actor) return;
    setBusy(true);
    try {
      await sendStudentReminder({
        actor,
        studentUid: target.profile.uid,
        studentName: target.profile.fullName,
        category: target.isInactive ? 'inactivity' : reminderCategory,
        message: (customText || reminderMsg).trim(),
      });
      showToast(`Reminder sent to ${target.profile.fullName}`);
      await refresh();
    } catch (err) {
      console.error(err);
      setErrorMsg('Failed to send reminder.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveOverrideWeek = async () => {
    if (!actor || !active) return;
    setBusy(true);
    try {
      await overrideStudentWeek(actor, active.profile.uid, active.profile.fullName, overrideWeekInput);
      showToast(
        overrideWeekInput === 0
          ? 'Returned to sequential lock rule'
          : `Unlocked through Week ${overrideWeekInput}`
      );
      await refresh();
    } catch (err) {
      console.error(err);
      setErrorMsg('Failed to save week override.');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmReset = async () => {
    if (!actor || !active || !confirmAction) return;
    setBusy(true);
    try {
      if (confirmAction === 'reset_exam') {
        await resetStudentFinalExam(actor, active.profile.uid, active.profile.fullName);
        showToast(`Final Exam unlocked for ${active.profile.fullName}`);
      } else if (confirmAction === 'reset_quiz') {
        await resetStudentQuizAttempt(actor, active.profile.uid, active.profile.fullName);
        showToast(`Timed Quiz reset for ${active.profile.fullName}`);
      } else if (confirmAction === 'promote_admin') {
        await switchAccountCategory(actor, active.profile, 'admin');
        showToast(`Switched ${active.profile.fullName} to Admin category`);
      }
      setConfirmAction(null);
      await refresh();
    } catch (err) {
      console.error(err);
      setErrorMsg(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleSuperAdmin = async (row: StudentCohortRow, makeSuper: boolean) => {
    if (!actor) return;
    setBusy(true);
    try {
      await assignSuperAdminSeat(
        actor,
        { uid: row.profile.uid, email: row.profile.email, fullName: row.profile.fullName },
        makeSuper
      );
      showToast(makeSuper ? `${row.profile.fullName} assigned Super Admin Seat #2` : `Removed Super Admin seat from ${row.profile.fullName}`);
      await refresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update Super Admin seat.');
    } finally {
      setBusy(false);
    }
  };

  const handleRevokeAdmin = async (row: StudentCohortRow) => {
    if (!actor) return;
    setBusy(true);
    try {
      await revokeAdminAccess(actor, {
        uid: row.profile.uid,
        email: row.profile.email,
        fullName: row.profile.fullName,
      });
      showToast(`Moved ${row.profile.fullName} to Student category`);
      await refresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to revoke Admin access.');
    } finally {
      setBusy(false);
    }
  };

  const handleOpenCleanSlateModal = async () => {
    if (!actor || !isSuperAdmin) return;
    setResetModalOpen(true);
    setResetConfirmText('');
    setResetPreview(null);
    setResetPreviewLoading(true);
    try {
      const counts = await previewCleanSlateCounts(actor);
      setResetPreview(counts);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not load reset preview.');
      setResetModalOpen(false);
    } finally {
      setResetPreviewLoading(false);
    }
  };

  const handleExecuteCleanSlate = async () => {
    if (!actor || !isSuperAdmin || resetConfirmText.trim().toUpperCase() !== 'RESET') return;
    setBusy(true);
    try {
      const cleared = await runCleanSlateReset(actor);
      setResetModalOpen(false);
      setResetConfirmText('');
      setSelectedUid('');
      showToast(
        `Clean Slate complete: cleared ${cleared.users} user(s), ${cleared.caseWorkDocs} case doc(s), ${cleared.workspaceDocs} workspace doc(s), ${cleared.trainerReviews} review(s), and ${cleared.reminders} reminder(s).`
      );
      await refresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Clean Slate Reset failed. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  if (!isOrgAdmin) {
    return (
      <div className="max-w-xl mx-auto bg-[#16191F] border border-[#2A303B] rounded-xl p-8 text-center">
        <p className="text-sm font-semibold text-[#F3F6FA] mb-2">Approved Admin access required</p>
        <p className="text-xs text-[#A3ADBC]">
          Only approved Arzon Global Admins and Super Admins can access approvals, student monitoring, and trainer mentoring tools.
        </p>
      </div>
    );
  }

  return (
    <div className="max-w-[1380px] mx-auto space-y-5">
      {/* Header */}
      <div className="bg-[#16191F] border border-[#2A303B] rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-mono text-[#38BDF8] mb-1 inline-flex items-center gap-1.5">
            {isSuperAdmin && <Shield className="w-3.5 h-3.5 text-[#34D399]" />}
            {isSuperAdmin ? 'Super Admin' : 'Admin'} Portal · Includes Approvals, Monitoring &amp; Trainer Viva Mentoring
          </p>
          <h1 className="text-2xl font-semibold text-[#F3F6FA]">Unified Admin &amp; Trainer Portal</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {inactiveRows.length > 0 && (
            <button
              type="button"
              onClick={() => setAlertPopupOpen(true)}
              className="btn-tactile inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#FB7185] bg-[#FB7185]/12 border border-[#FB7185]/40 rounded-lg hover:bg-[#FB7185]/20 cursor-pointer whitespace-nowrap"
            >
              <AlertTriangle className="w-3.5 h-3.5" />
              {inactiveRows.length} Idle ≥ {INACTIVITY_THRESHOLD_DAYS}d
            </button>
          )}
          <button
            type="button"
            onClick={async () => {
              const { downloadNonPharmaGuidePdf } = await import('../lib/nonPharmaGuidePdf');
              downloadNonPharmaGuidePdf();
              showToast('Downloaded Arzon Vigilance Lab Non-Pharma Guide (PDF)');
            }}
            className="btn-tactile inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#38BDF8] bg-[#38BDF8]/10 border border-[#38BDF8]/35 rounded-lg hover:bg-[#38BDF8]/20 cursor-pointer whitespace-nowrap"
          >
            <FileDown className="w-3.5 h-3.5" />
            Non-Pharma Guide (PDF)
          </button>
          <button
            type="button"
            onClick={refresh}
            className="btn-tactile inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#CBD5E1] bg-[#0F1114] border border-[#2A303B] rounded-lg hover:border-[#38BDF8]/50 cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
        </div>
      </div>

      {toast && (
        <div className="bg-[#10B981]/12 border border-[#34D399]/35 rounded-xl px-4 py-2.5 text-xs font-medium text-[#34D399] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          {toast}
        </div>
      )}
      {errorMsg && (
        <div className="bg-[#FB7185]/12 border border-[#FB7185]/35 rounded-xl px-4 py-2.5 text-xs font-medium text-[#FB7185] flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          {errorMsg}
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 bg-[#16191F] border border-[#2A303B] rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-[#2A303B]">
        <div className="p-4">
          <p className="text-xs text-[#A3ADBC]">Pending Approvals</p>
          <p className={`font-mono text-2xl font-semibold tabular-nums mt-0.5 ${totalPendingCount > 0 ? 'text-[#FBBF24]' : 'text-[#34D399]'}`}>
            {totalPendingCount}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-[#A3ADBC]">Approved Students</p>
          <p className="font-mono text-2xl font-semibold text-[#F3F6FA] tabular-nums mt-0.5">{studentRows.length}</p>
        </div>
        <div className="p-4">
          <p className="text-xs text-[#A3ADBC]">Inactive ≥ {INACTIVITY_THRESHOLD_DAYS}d</p>
          <p className={`font-mono text-2xl font-semibold tabular-nums mt-0.5 ${inactiveRows.length > 0 ? 'text-[#FB7185]' : 'text-[#34D399]'}`}>
            {inactiveRows.length}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-[#A3ADBC]">Completed</p>
          <p className="font-mono text-2xl font-semibold text-[#34D399] tabular-nums mt-0.5">{completedCount}</p>
        </div>
        <div className="p-4">
          <p className="text-xs text-[#A3ADBC]">Super Admin Seats</p>
          <p className="font-mono text-2xl font-semibold text-[#38BDF8] tabular-nums mt-0.5">
            {effectiveSuperAdminCount} / {MAX_SUPER_ADMINS}
          </p>
        </div>
      </div>

      {/* Unified Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 bg-[#16191F] border border-[#2A303B] p-1.5 rounded-xl w-fit">
        {(
          [
            { id: 'approvals', label: `Approvals (${totalPendingCount})`, icon: UserCheck },
            { id: 'students', label: 'Students & Mentoring', icon: ClipboardCheck },
            { id: 'team', label: 'Admins & Super Admins', icon: UserCog },
            ...(isSuperAdmin ? ([{ id: 'audit', label: `Audit Log (${auditLogs.length})`, icon: History }] as const) : []),
          ] as const
        ).map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`btn-tactile inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg cursor-pointer whitespace-nowrap ${
                tab === t.id ? 'bg-[#38BDF8] text-[#08111A]' : 'text-[#A3ADBC] hover:text-[#F3F6FA] hover:bg-white/[0.05]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="bg-[#16191F] border border-[#2A303B] rounded-xl p-10 text-center text-xs text-[#7A8597]">
          Loading portal data...
        </div>
      ) : tab === 'approvals' ? (
        <div className="space-y-5">
          {/* Pending Students */}
          <div className="bg-[#16191F] border border-[#2A303B] rounded-xl overflow-hidden">
            <div className="p-4 border-b border-white/[0.08]">
              <h2 className="text-sm font-semibold text-[#F3F6FA]">Pending Student Signups ({pendingStudents.length})</h2>
              <p className="text-xs text-[#7A8597] mt-0.5">
                New students cannot access 12-Week Task cases until an Admin approves their profile.
              </p>
            </div>
            {pendingStudents.length === 0 ? (
              <p className="p-6 text-xs text-[#7A8597] text-center">No pending Student requests right now.</p>
            ) : (
              <div className="divide-y divide-white/[0.06]">
                {pendingStudents.map((u) => (
                  <div key={u.uid} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-[#F3F6FA]">{u.fullName}</p>
                      <p className="text-xs text-[#A3ADBC] flex flex-wrap items-center gap-x-2.5 gap-y-0.5 mt-0.5">
                        <span className="inline-flex items-center gap-1">
                          <Mail className="w-3 h-3 text-[#38BDF8]" />
                          {u.email}
                        </span>
                        <span className="inline-flex items-center gap-1 tabular-nums">
                          <Phone className="w-3 h-3 text-[#34D399]" />
                          {u.mobileNumber || 'Not provided'}
                        </span>
                      </p>
                      <p className="text-[11px] text-[#7A8597] mt-0.5">
                        {u.degree}
                        {u.graduationYear ? ` (${u.graduationYear})` : ''}
                        {u.collegeName ? ` · ${u.collegeName}` : ''}
                        {u.city ? ` · ${u.city}` : ''} · {u.cohort} · Target role: {u.targetRole}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleReject(u)}
                        className="btn-tactile px-3 py-1.5 text-xs font-medium text-[#FB7185] bg-[#0F1114] border border-[#FB7185]/30 rounded-lg hover:bg-[#FB7185]/10 cursor-pointer"
                      >
                        Reject
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleApprove(u, 'student')}
                        className="btn-tactile px-3.5 py-1.5 text-xs font-semibold text-[#08111A] bg-[#34D399] rounded-lg hover:bg-[#6EE7B7] cursor-pointer"
                      >
                        Approve Student
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Pending Admins (Super Admin Only!) */}
          {isSuperAdmin && (
            <div className="bg-[#16191F] border border-[#38BDF8]/30 rounded-xl overflow-hidden">
              <div className="p-4 border-b border-white/[0.08]">
                <h2 className="text-sm font-semibold text-[#F3F6FA]">Pending Admin / Trainer Requests ({pendingAdmins.length})</h2>
                <p className="text-xs text-[#7A8597] mt-0.5">
                  Super Admin only: pending Admin accounts have zero access to student records until you approve them.
                </p>
              </div>
              {pendingAdmins.length === 0 ? (
                <p className="p-6 text-xs text-[#7A8597] text-center">No pending Admin requests right now.</p>
              ) : (
                <div className="divide-y divide-white/[0.06]">
                  {pendingAdmins.map((u) => (
                    <div key={u.uid} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold text-[#F3F6FA]">{u.fullName}</p>
                        <p className="text-xs text-[#A3ADBC]">
                          {u.email} · {u.departmentTitle || 'Admin / Trainer'}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleReject(u)}
                          className="btn-tactile px-3 py-1.5 text-xs font-medium text-[#FB7185] bg-[#0F1114] border border-[#FB7185]/30 rounded-lg hover:bg-[#FB7185]/10 cursor-pointer"
                        >
                          Reject
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleApprove(u, 'admin')}
                          className="btn-tactile px-3.5 py-1.5 text-xs font-semibold text-[#08111A] bg-[#38BDF8] rounded-lg hover:bg-[#7DD3FC] cursor-pointer"
                        >
                          Approve as Admin
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      ) : tab === 'students' ? (
        <div className="space-y-4">
          <div className="bg-[#16191F] border border-[#2A303B] rounded-xl p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-3.5 h-3.5 text-[#7A8597] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search student, email, mobile, college, city, or cohort..."
                className="w-full pl-9 pr-3 py-2 text-xs bg-[#0F1114] border border-[#2A303B] rounded-lg text-[#F3F6FA] placeholder-[#7A8597] focus:border-[#38BDF8] focus:outline-none"
              />
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'all', label: `All (${studentRows.length})` },
                  { id: 'inactive', label: `Inactive ≥3d (${inactiveRows.length})` },
                  { id: 'recommended', label: `Tagged (${recommendedCount})` },
                  { id: 'completed', label: `Completed (${completedCount})` },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFilter(f.id)}
                  className={`btn-tactile px-3 py-1.5 text-xs font-medium rounded-lg border cursor-pointer whitespace-nowrap ${
                    filter === f.id
                      ? 'bg-[#38BDF8]/15 border-[#38BDF8]/50 text-[#38BDF8]'
                      : 'bg-[#0F1114] border-[#2A303B] text-[#A3ADBC] hover:text-[#F3F6FA]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
              <button
                type="button"
                onClick={handleExportContactsCsv}
                className="btn-tactile inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-[#34D399]/35 bg-[#34D399]/10 text-[#34D399] hover:bg-[#34D399]/20 cursor-pointer whitespace-nowrap"
              >
                <FileDown className="w-3.5 h-3.5" />
                Export CSV
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
            <div className="xl:col-span-7 bg-[#16191F] border border-[#2A303B] rounded-xl overflow-hidden overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#12151A] border-b border-white/[0.08] text-[#7A8597]">
                  <tr>
                    <th className="py-2.5 px-4 font-semibold">Student</th>
                    <th className="py-2.5 px-3 font-semibold">Progress</th>
                    <th className="py-2.5 px-3 font-semibold">Current / Stuck At</th>
                    <th className="py-2.5 px-3 font-semibold">Activity</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {filteredRows.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-8 text-center text-[#7A8597]">
                        No approved students match this filter.
                      </td>
                    </tr>
                  ) : (
                    filteredRows.map((r) => (
                      <tr
                        key={r.profile.uid}
                        onClick={() => setSelectedUid(r.profile.uid)}
                        className={`cursor-pointer transition-colors ${
                          selectedUid === r.profile.uid ? 'bg-[#38BDF8]/10' : 'hover:bg-[#1E232B]/70'
                        }`}
                      >
                        <td className="py-3 px-4">
                          <p className="font-semibold text-[#F3F6FA]">{r.profile.fullName}</p>
                          <p className="text-[11px] text-[#7A8597]">
                            {r.profile.cohort} · {r.profile.degree}
                            {r.profile.recommendationTag && r.profile.recommendationTag !== 'none' && (
                              <span className="text-[#34D399] ml-1.5">
                                · {RECOMMENDATION_LABELS[r.profile.recommendationTag]}
                              </span>
                            )}
                          </p>
                          {r.profile.mobileNumber && (
                            <p className="text-[11px] text-[#A3ADBC] tabular-nums mt-0.5">
                              {r.profile.mobileNumber}
                            </p>
                          )}
                        </td>
                        <td className="py-3 px-3">
                          <p className="font-mono font-semibold text-[#F3F6FA] tabular-nums">{r.completionPct}%</p>
                          <div className="h-1 w-16 bg-[#0F1114] rounded-full overflow-hidden mt-1">
                            <div className="h-full bg-[#38BDF8] rounded-full" style={{ width: `${r.completionPct}%` }} />
                          </div>
                        </td>
                        <td className="py-3 px-3 text-[#CBD5E1]">
                          <p>{r.stuckLabel}</p>
                          <p className="text-[11px] text-[#7A8597] tabular-nums">
                            {r.passedCount} passed · Art {r.screenedCount}/12
                          </p>
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          {r.isInactive ? (
                            <span className="inline-flex items-center gap-1 font-mono font-semibold text-[#FB7185] tabular-nums">
                              <AlertTriangle className="w-3.5 h-3.5" />
                              {r.daysInactive}d idle
                            </span>
                          ) : (
                            <span className="font-mono text-[#34D399] tabular-nums">
                              {r.daysInactive === 0 ? 'Today' : `${r.daysInactive}d ago`}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {active && (
              <div className="xl:col-span-5 bg-[#16191F] border border-[#2A303B] rounded-xl p-5 space-y-4">
                <div className="pb-3 border-b border-white/[0.08] flex items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <h2 className="text-base font-semibold text-[#F3F6FA]">{active.profile.fullName}</h2>
                    <a
                      href={`mailto:${active.profile.email}`}
                      className="text-xs text-[#A3ADBC] hover:text-[#38BDF8] inline-flex items-center gap-1.5 break-all"
                    >
                      <Mail className="w-3 h-3 text-[#38BDF8] shrink-0" />
                      {active.profile.email}
                    </a>
                    <div className="text-xs text-[#A3ADBC] flex items-center gap-1.5 tabular-nums">
                      <Phone className="w-3 h-3 text-[#34D399] shrink-0" />
                      {active.profile.mobileNumber ? (
                        <a
                          href={`tel:${active.profile.mobileNumber.replace(/[^\d+]/g, '')}`}
                          className="hover:text-[#34D399]"
                        >
                          {active.profile.mobileNumber}
                        </a>
                      ) : (
                        <span className="text-[#7A8597]">Mobile not provided yet</span>
                      )}
                    </div>
                    {(active.profile.collegeName || active.profile.graduationYear || active.profile.city) && (
                      <div className="text-[11px] text-[#CBD5E1] flex flex-wrap items-center gap-x-2.5 gap-y-0.5 pt-0.5">
                        {(active.profile.collegeName || active.profile.graduationYear) && (
                          <span className="inline-flex items-center gap-1">
                            <GraduationCap className="w-3 h-3 text-[#38BDF8] shrink-0" />
                            {active.profile.collegeName || active.profile.degree}
                            {active.profile.graduationYear ? ` · ${active.profile.graduationYear}` : ''}
                          </span>
                        )}
                        {active.profile.city && (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="w-3 h-3 text-[#34D399] shrink-0" />
                            {active.profile.city}
                          </span>
                        )}
                      </div>
                    )}
                    <p className="text-[11px] text-[#7A8597] pt-0.5 tabular-nums">
                      {active.stuckLabel} · {active.daysInactive === 0 ? 'Active today' : `${active.daysInactive}d ago`}
                    </p>
                  </div>
                  <span className="font-mono text-lg font-semibold text-[#38BDF8] tabular-nums">
                    {active.completionPct}%
                  </span>
                </div>

                {/* Merged Trainer Viva & Evaluation Panel */}
                <div className="p-3.5 bg-[#0F1114] border border-[#2A303B] rounded-xl space-y-3">
                  <p className="text-xs font-semibold text-[#F3F6FA]">Trainer Mentoring &amp; Viva Evaluation</p>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] text-[#CBD5E1] mb-1">Viva Score (0–15)</label>
                      <input
                        type="number"
                        min={0}
                        max={15}
                        value={vivaScore}
                        onChange={(e) => setVivaScore(Number(e.target.value))}
                        className="w-full px-3 py-1.5 text-xs font-mono bg-[#16191F] border border-[#2A303B] rounded-lg text-[#F3F6FA] tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-[#CBD5E1] mb-1">Program Status</label>
                      <select
                        value={completionStatus}
                        onChange={(e) => setCompletionStatus(e.target.value as 'in_progress' | 'reassessment_needed' | 'completed')}
                        className="w-full px-2.5 py-1.5 text-xs bg-[#16191F] border border-[#2A303B] rounded-lg text-[#F3F6FA]"
                      >
                        <option value="in_progress">In Progress</option>
                        <option value="reassessment_needed">Reassessment Needed</option>
                        <option value="completed">Completed</option>
                      </select>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] text-[#CBD5E1] mb-1">Cohort</label>
                      <input
                        value={cohortInput}
                        onChange={(e) => setCohortInput(e.target.value)}
                        className="w-full px-3 py-1.5 text-xs bg-[#16191F] border border-[#2A303B] rounded-lg text-[#F3F6FA]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-[#CBD5E1] mb-1">Recommendation</label>
                      <select
                        value={recTag}
                        onChange={(e) => setRecTag(e.target.value as RecommendationTag)}
                        className="w-full px-2.5 py-1.5 text-xs bg-[#16191F] border border-[#2A303B] rounded-lg text-[#F3F6FA]"
                      >
                        {Object.entries(RECOMMENDATION_LABELS).map(([k, label]) => (
                          <option key={k} value={k}>{label}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <textarea
                    rows={2}
                    value={vivaNotes}
                    onChange={(e) => setVivaNotes(e.target.value)}
                    placeholder="Trainer coaching & viva feedback notes..."
                    className="w-full px-3 py-2 text-xs bg-[#16191F] border border-[#2A303B] rounded-lg text-[#F3F6FA] placeholder-[#7A8597]"
                  />
                  <textarea
                    rows={2}
                    value={leadershipNote}
                    onChange={(e) => setLeadershipNote(e.target.value)}
                    placeholder="Internal Admin / placement recommendation note..."
                    className="w-full px-3 py-2 text-xs bg-[#16191F] border border-[#2A303B] rounded-lg text-[#F3F6FA] placeholder-[#7A8597]"
                  />
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleSaveVivaAndNotes}
                    className="btn-tactile w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#08111A] bg-[#38BDF8] rounded-lg hover:bg-[#7DD3FC] cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    Save Evaluation &amp; Student Updates
                  </button>
                </div>

                {/* Send Reminder */}
                <div className="p-3.5 bg-[#0F1114] border border-[#2A303B] rounded-xl space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-[#F3F6FA] inline-flex items-center gap-1.5">
                      <Bell className="w-3.5 h-3.5 text-[#38BDF8]" />
                      Send Reminder
                    </p>
                    <select
                      value={reminderCategory}
                      onChange={(e) => {
                        const cat = e.target.value as ReminderRecord['category'];
                        setReminderCategory(cat);
                        setReminderMsg(REMINDER_PRESETS[cat][0]);
                      }}
                      className="px-2 py-1 text-[11px] bg-[#16191F] border border-[#2A303B] rounded text-[#F3F6FA]"
                    >
                      <option value="inactivity">Inactivity</option>
                      <option value="milestone">Milestone</option>
                      <option value="feedback">Feedback</option>
                      <option value="general">General</option>
                    </select>
                  </div>
                  <textarea
                    rows={2}
                    value={reminderMsg}
                    onChange={(e) => setReminderMsg(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs bg-[#16191F] border border-[#2A303B] rounded-lg text-[#F3F6FA]"
                  />
                  <button
                    type="button"
                    disabled={busy || !reminderMsg.trim()}
                    onClick={() => handleQuickReminder(active)}
                    className="btn-tactile w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#38BDF8] bg-[#38BDF8]/12 border border-[#38BDF8]/35 rounded-lg hover:bg-[#38BDF8]/20 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    Send to Student Inbox
                  </button>
                </div>

                {/* Override Week & Resets */}
                <div className="space-y-2.5 pt-2 border-t border-white/[0.08]">
                  <div className="flex items-center gap-2">
                    <select
                      value={overrideWeekInput}
                      onChange={(e) => setOverrideWeekInput(Number(e.target.value))}
                      className="flex-1 px-2.5 py-2 text-xs bg-[#0F1114] border border-[#2A303B] rounded-lg text-[#F3F6FA]"
                    >
                      <option value={0}>Default sequential lock rule</option>
                      {Array.from({ length: 12 }, (_, i) => i + 1).map((wk) => (
                        <option key={wk} value={wk}>
                          Override unlock to Week {wk}{wk >= 6 ? ' (+Project 1)' : ''}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleSaveOverrideWeek}
                      className="btn-tactile inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold text-[#38BDF8] bg-[#0F1114] border border-[#38BDF8]/35 rounded-lg hover:bg-[#38BDF8]/10 cursor-pointer"
                    >
                      <Unlock className="w-3.5 h-3.5" />
                      Apply
                    </button>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={busy || active.finalExamScore === null}
                      onClick={() => setConfirmAction('reset_exam')}
                      className="btn-tactile flex-1 inline-flex items-center justify-center gap-1 px-3 py-1.5 text-[11px] font-medium text-[#FB7185] bg-[#0F1114] border border-[#FB7185]/30 rounded-lg cursor-pointer disabled:opacity-40"
                    >
                      <RotateCcw className="w-3 h-3" /> Reset Final Exam
                    </button>
                    <button
                      type="button"
                      disabled={busy || !active.quizSubmitted}
                      onClick={() => setConfirmAction('reset_quiz')}
                      className="btn-tactile flex-1 inline-flex items-center justify-center gap-1 px-3 py-1.5 text-[11px] font-medium text-[#FBBF24] bg-[#0F1114] border border-[#FBBF24]/30 rounded-lg cursor-pointer disabled:opacity-40"
                    >
                      <RotateCcw className="w-3 h-3" /> Reset Quiz
                    </button>
                  </div>
                  {isSuperAdmin && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setConfirmAction('promote_admin')}
                      className="btn-tactile w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-[11px] font-semibold text-[#38BDF8] bg-[#38BDF8]/8 border border-[#38BDF8]/30 rounded-lg hover:bg-[#38BDF8]/15 cursor-pointer disabled:opacity-40"
                    >
                      <ArrowLeftRight className="w-3.5 h-3.5" />
                      Switch Category: Student → Admin (Super Admin Only)
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      ) : tab === 'team' ? (
        <div className="space-y-5">
        <div className="bg-[#16191F] border border-[#2A303B] rounded-xl overflow-hidden overflow-x-auto">
          <div className="p-4 border-b border-white/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[#F3F6FA]">Approved Admins &amp; Super Admins</h2>
              <p className="text-xs text-[#7A8597] mt-0.5">
                Hard limit: maximum <strong>{MAX_SUPER_ADMINS} Super Admins</strong>. Only Super Admins can approve new Admin profiles or assign Seat #2.
              </p>
            </div>
            <span className="font-mono text-xs font-semibold text-[#38BDF8] tabular-nums">
              Super Admin Seats: {effectiveSuperAdminCount} / {MAX_SUPER_ADMINS}
            </span>
          </div>
          <table className="w-full text-left text-xs">
            <thead className="bg-[#12151A] border-b border-white/[0.08] text-[#7A8597]">
              <tr>
                <th className="py-2.5 px-4 font-semibold">Admin / Staff</th>
                <th className="py-2.5 px-3 font-semibold">Department / Title</th>
                <th className="py-2.5 px-3 font-semibold">Level</th>
                {isSuperAdmin && <th className="py-2.5 px-4 font-semibold text-right">Super Admin Controls</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {rows
                .filter((r) => r.profile.role === 'admin' || admins.some((a) => a.uid === r.profile.uid))
                .map((r) => {
                  const isPrimary = r.profile.email.toLowerCase() === PRIMARY_ADMIN_EMAIL.toLowerCase();
                  const isRowSa = isPrimary || superAdmins.some((s) => s.uid === r.profile.uid);
                  const seatFull = effectiveSuperAdminCount >= MAX_SUPER_ADMINS;
                  return (
                    <tr key={r.profile.uid} className="hover:bg-[#1E232B]/50">
                      <td className="py-3 px-4">
                        <p className="font-semibold text-[#F3F6FA]">{r.profile.fullName}</p>
                        <p className="text-[11px] text-[#7A8597]">{r.profile.email}</p>
                      </td>
                      <td className="py-3 px-3 text-[#A3ADBC]">
                        {r.profile.departmentTitle || 'Admin / Trainer'}
                      </td>
                      <td className="py-3 px-3">
                        <span className={`font-mono text-[11px] uppercase font-semibold inline-flex items-center gap-1 ${isRowSa ? 'text-[#34D399]' : 'text-[#38BDF8]'}`}>
                          <Shield className="w-3 h-3" />
                          {isPrimary ? 'Super Admin #1' : isRowSa ? 'Super Admin #2' : 'Admin (incl. Trainer)'}
                        </span>
                      </td>
                      {isSuperAdmin && (
                        <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                          {isPrimary ? (
                            <span className="text-[11px] text-[#7A8597]">Protected Seat #1</span>
                          ) : (
                            <>
                              {isRowSa ? (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => handleToggleSuperAdmin(r, false)}
                                  className="btn-tactile px-2.5 py-1.5 text-[11px] text-[#FBBF24] bg-[#0F1114] border border-[#FBBF24]/30 rounded-lg cursor-pointer"
                                >
                                  Release Seat #2
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  disabled={busy || seatFull}
                                  onClick={() => handleToggleSuperAdmin(r, true)}
                                  className="btn-tactile px-2.5 py-1.5 text-[11px] font-semibold text-[#08111A] bg-[#34D399] rounded-lg cursor-pointer disabled:opacity-40"
                                >
                                  {seatFull ? '2/2 Seats Full' : 'Make Super Admin #2'}
                                </button>
                              )}
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleRevokeAdmin(r)}
                                className="btn-tactile px-2.5 py-1.5 text-[11px] text-[#FB7185] bg-[#0F1114] border border-[#FB7185]/30 rounded-lg cursor-pointer"
                              >
                                Move to Student
                              </button>
                            </>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>

        {isSuperAdmin && (
          <div className="bg-[#16191F] border border-[#FB7185]/35 rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <h3 className="text-sm font-semibold text-[#F3F6FA] inline-flex items-center gap-2">
                <Trash2 className="w-4 h-4 text-[#FB7185]" />
                Clean Slate Data Reset (Super Admin Only)
              </h3>
              <p className="text-xs text-[#A3ADBC] leading-relaxed max-w-2xl">
                Permanently deletes all previous non-Super-Admin user profiles, Admin entries, case submissions, workspace progress, reviews, and reminders so you can relaunch cleanly. Your Primary Super Admin account (<strong className="text-[#F3F6FA]">{PRIMARY_ADMIN_EMAIL}</strong>) and the immutable Audit Log remain protected.
              </p>
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={handleOpenCleanSlateModal}
              className="btn-tactile inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-[#FECDD3] bg-[#FB7185]/12 border border-[#FB7185]/40 rounded-lg hover:bg-[#FB7185]/20 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Review &amp; Clear Previous Data
            </button>
          </div>
        )}
        </div>
      ) : (
        <div className="bg-[#16191F] border border-[#2A303B] rounded-xl overflow-hidden overflow-x-auto">
          <div className="p-4 border-b border-white/[0.08]">
            <h2 className="text-sm font-semibold text-[#F3F6FA]">Immutable Audit Log (Super Admin Only)</h2>
          </div>
          <table className="w-full text-left text-xs">
            <thead className="bg-[#12151A] border-b border-white/[0.08] text-[#7A8597]">
              <tr>
                <th className="py-2.5 px-4 font-semibold">Timestamp</th>
                <th className="py-2.5 px-3 font-semibold">Actor</th>
                <th className="py-2.5 px-3 font-semibold">Action</th>
                <th className="py-2.5 px-4 font-semibold">Detail</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {auditLogs.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-8 text-center text-[#7A8597]">No audit events logged yet.</td>
                </tr>
              ) : (
                auditLogs.map((log) => (
                  <tr key={log.id}>
                    <td className="py-3 px-4 font-mono text-[11px] text-[#7A8597] whitespace-nowrap tabular-nums">
                      {log.createdAtIso ? log.createdAtIso.replace('T', ' ').slice(0, 16) : '—'}
                    </td>
                    <td className="py-3 px-3 text-[#F3F6FA]">{log.actorName}</td>
                    <td className="py-3 px-3 font-mono text-[11px] text-[#38BDF8] whitespace-nowrap">{log.action}</td>
                    <td className="py-3 px-4 text-[#A3ADBC]">
                      {log.targetName && <span className="text-[#F3F6FA] font-medium mr-1.5">[{log.targetName}]</span>}
                      {log.detail}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* 3-Day Inactivity Popup */}
      {alertPopupOpen && inactiveRows.length > 0 && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs">
          <div className="w-full max-w-2xl bg-[#16191F] border border-[#FB7185]/40 rounded-2xl overflow-hidden shadow-2xl">
            <div className="p-5 bg-[#FB7185]/10 border-b border-[#FB7185]/25 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <AlertTriangle className="w-5 h-5 text-[#FB7185] shrink-0" />
                <div>
                  <h3 className="text-base font-semibold text-[#F3F6FA]">
                    Inactivity Alert: {inactiveRows.length} Student{inactiveRows.length > 1 ? 's' : ''} Idle ≥ {INACTIVITY_THRESHOLD_DAYS} Days
                  </h3>
                  <p className="text-xs text-[#CBD5E1]">Send a reminder directly to their inbox or inspect their stuck point.</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => { setAlertPopupOpen(false); setAlertDismissed(true); }}
                className="p-1 text-[#A3ADBC] hover:text-[#F3F6FA] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="max-h-80 overflow-y-auto divide-y divide-white/[0.06] px-5">
              {inactiveRows.map((r) => (
                <div key={r.profile.uid} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-[#F3F6FA]">
                      {r.profile.fullName}{' '}
                      <span className="font-mono text-xs text-[#FB7185] ml-1.5 tabular-nums">{r.daysInactive}d idle</span>
                    </p>
                    <p className="text-xs text-[#A3ADBC]">{r.profile.cohort} · {r.stuckLabel}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedUid(r.profile.uid);
                        setTab('students');
                        setAlertPopupOpen(false);
                        setAlertDismissed(true);
                      }}
                      className="btn-tactile px-3 py-1.5 text-xs text-[#CBD5E1] bg-[#0F1114] border border-[#2A303B] rounded-lg cursor-pointer"
                    >
                      Inspect
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleQuickReminder(r, REMINDER_PRESETS.inactivity[0])}
                      className="btn-tactile inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-[#08111A] bg-[#38BDF8] rounded-lg cursor-pointer"
                    >
                      <Send className="w-3 h-3" /> Send Reminder
                    </button>
                  </div>
                </div>
              ))}
            </div>
            <div className="p-4 border-t border-white/[0.08] flex justify-end">
              <button
                type="button"
                onClick={() => { setAlertPopupOpen(false); setAlertDismissed(true); }}
                className="btn-tactile px-4 py-2 text-xs text-[#CBD5E1] bg-[#0F1114] border border-[#2A303B] rounded-lg cursor-pointer"
              >
                Snooze for This Session
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Reset / Category Switch Modal */}
      {confirmAction && active && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs">
          <div className="w-full max-w-md bg-[#16191F] border border-[#2A303B] rounded-2xl p-6 space-y-4">
            <h3 className="text-base font-semibold text-[#F3F6FA]">
              {confirmAction === 'reset_exam'
                ? 'Reset Final Exam Attempt?'
                : confirmAction === 'reset_quiz'
                ? 'Reset Timed Quiz Attempt?'
                : 'Switch Account to Admin Category?'}
            </h3>
            <p className="text-xs text-[#A3ADBC]">
              {confirmAction === 'promote_admin' ? (
                <>
                  Moves <strong className="text-[#F3F6FA]">{active.profile.fullName}</strong> ({active.profile.email}) from the <strong className="text-[#F3F6FA]">Student</strong> category to the <strong className="text-[#38BDF8]">Admin</strong> category. This grants access to Approvals and Student Monitoring and is logged in the Audit Log.
                </>
              ) : (
                <>
                  Unlocks a fresh attempt for <strong className="text-[#F3F6FA]">{active.profile.fullName}</strong> and records it in the Audit Log.
                </>
              )}
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmAction(null)}
                className="btn-tactile px-3.5 py-2 text-xs text-[#CBD5E1] bg-[#0F1114] border border-[#2A303B] rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleConfirmReset}
                className={`btn-tactile px-4 py-2 text-xs font-semibold text-[#08111A] rounded-lg cursor-pointer ${
                  confirmAction === 'promote_admin' ? 'bg-[#38BDF8]' : 'bg-[#FB7185]'
                }`}
              >
                {confirmAction === 'promote_admin' ? 'Confirm Switch to Admin' : 'Confirm Reset'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Super Admin Clean Slate Reset Modal */}
      {resetModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
        >
          <div className="w-full max-w-lg bg-[#16191F] border border-[#FB7185]/45 rounded-2xl p-6 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-[#F3F6FA] inline-flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-[#FB7185]" />
                  Confirm Clean Slate Data Reset
                </h3>
                <p className="text-xs text-[#A3ADBC] mt-1">
                  This clears Firestore records for everyone except <strong className="text-[#34D399]">{PRIMARY_ADMIN_EMAIL}</strong>.
                </p>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => setResetModalOpen(false)}
                className="text-[#A3ADBC] hover:text-[#F3F6FA] p-1 cursor-pointer"
                aria-label="Close reset dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {resetPreviewLoading || !resetPreview ? (
              <div className="py-6 text-center text-xs text-[#94A3B8]">
                Scanning Firestore records to prepare exact deletion preview...
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs bg-[#0F1114] border border-[#2A303B] rounded-xl p-4">
                  <div>
                    <p className="text-[#7A8597]">User Profiles</p>
                    <p className="font-mono text-lg font-semibold text-[#F3F6FA] tabular-nums">{resetPreview.users}</p>
                  </div>
                  <div>
                    <p className="text-[#7A8597]">Case Docs</p>
                    <p className="font-mono text-lg font-semibold text-[#F3F6FA] tabular-nums">{resetPreview.caseWorkDocs}</p>
                  </div>
                  <div>
                    <p className="text-[#7A8597]">Workspace Docs</p>
                    <p className="font-mono text-lg font-semibold text-[#F3F6FA] tabular-nums">{resetPreview.workspaceDocs}</p>
                  </div>
                  <div>
                    <p className="text-[#7A8597]">Admin Entries</p>
                    <p className="font-mono text-lg font-semibold text-[#F3F6FA] tabular-nums">{resetPreview.admins + resetPreview.superAdmins}</p>
                  </div>
                  <div>
                    <p className="text-[#7A8597]">Trainer Reviews</p>
                    <p className="font-mono text-lg font-semibold text-[#F3F6FA] tabular-nums">{resetPreview.trainerReviews}</p>
                  </div>
                  <div>
                    <p className="text-[#7A8597]">Reminders</p>
                    <p className="font-mono text-lg font-semibold text-[#F3F6FA] tabular-nums">{resetPreview.reminders}</p>
                  </div>
                </div>

                <p className="text-[11px] text-[#CBD5E1] leading-relaxed bg-[#0F1114] border border-[#2A303B] rounded-lg px-3.5 py-2.5">
                  Note: This clears all app database records. To also remove old test logins from Firebase Authentication itself, delete them directly in the Firebase Console under <strong>Authentication → Users</strong>.
                </p>

                <div>
                  <label htmlFor="clean-slate-confirm" className="block text-xs font-medium text-[#CBD5E1] mb-1.5">
                    Type <strong className="text-[#FB7185] font-mono">RESET</strong> to confirm permanent deletion
                  </label>
                  <input
                    id="clean-slate-confirm"
                    type="text"
                    value={resetConfirmText}
                    onChange={(e) => setResetConfirmText(e.target.value)}
                    placeholder="RESET"
                    className="w-full px-3.5 py-2 text-sm font-mono bg-[#0F1114] border border-[#2A303B] rounded-lg text-[#F3F6FA] focus:border-[#FB7185] focus:outline-none"
                  />
                </div>
              </>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={busy}
                onClick={() => setResetModalOpen(false)}
                className="btn-tactile px-3.5 py-2 text-xs text-[#CBD5E1] bg-[#0F1114] border border-[#2A303B] rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={
                  busy ||
                  resetPreviewLoading ||
                  !resetPreview ||
                  resetConfirmText.trim().toUpperCase() !== 'RESET'
                }
                onClick={handleExecuteCleanSlate}
                className="btn-tactile px-4 py-2 text-xs font-semibold text-[#08111A] bg-[#FB7185] rounded-lg cursor-pointer disabled:opacity-40"
              >
                {busy ? 'Clearing data...' : 'Permanently Clear Data'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
