import { Suspense, lazy, useEffect, useState } from 'react';
import { CheckCircle2, Clock, LogOut, MailCheck, RefreshCw, ShieldAlert } from 'lucide-react';
import { AppShell } from './components/AppShell';
import { ArzonBrandLockup } from './components/ArzonBrand';
import { AuthOnboarding } from './components/AuthOnboarding';
import { ErrorBoundary } from './components/ErrorBoundary';
import { OverviewDashboard } from './components/OverviewDashboard';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { WorkspaceProvider, useWorkspace } from './contexts/WorkspaceContext';
import { SYNTHETIC_CASES } from './data/cases';
import { LITERATURE_ABSTRACTS } from './data/literatureAndQuiz';
import type { AppView } from './types/pv';

const AssessmentHub = lazy(() => import('./components/AssessmentHub').then((m) => ({ default: m.AssessmentHub })));
const CaseLibrary = lazy(() => import('./components/CaseLibrary').then((m) => ({ default: m.CaseLibrary })));
const IcsrWorkbench = lazy(() => import('./components/IcsrWorkbench').then((m) => ({ default: m.IcsrWorkbench })));
const LiteratureDesk = lazy(() => import('./components/LiteratureDesk').then((m) => ({ default: m.LiteratureDesk })));
const OpsQualityDesk = lazy(() => import('./components/OpsQualityDesk').then((m) => ({ default: m.OpsQualityDesk })));
const OrgAdminPortal = lazy(() => import('./components/OrgAdminPortal').then((m) => ({ default: m.OrgAdminPortal })));
const PlatformGuide = lazy(() => import('./components/PlatformGuide').then((m) => ({ default: m.PlatformGuide })));

const VALID_VIEWS: AppView[] = ['overview', 'library', 'icsr', 'literature', 'ops', 'assessment', 'guide', 'admin'];

function parseHashRoute(): { view: AppView; caseId?: string } {
  try {
    const raw = window.location.hash.replace(/^#\/?/, '');
    if (!raw) return { view: 'overview' };
    const [seg, param] = raw.split('/');
    const view = VALID_VIEWS.includes(seg as AppView) ? (seg as AppView) : 'overview';
    return { view, caseId: param ? decodeURIComponent(param) : undefined };
  } catch {
    return { view: 'overview' };
  }
}

const BREADCRUMBS: Record<AppView, string> = {
  overview: 'Overview',
  library: `12-Week Task · ICSR Workbench (${SYNTHETIC_CASES.length} Cases)`,
  icsr: 'ICSR Workbench · Case Editor',
  literature: `Project 1 · Literature Screening (${LITERATURE_ABSTRACTS.length} Medical Articles)`,
  ops: 'Project 2 · PV Operations & Quality Desk (CAPA / SLA / QC)',
  assessment: 'Final Exam, Signal Lab & Transcript',
  guide: 'Platform Guide · Orientation & Quick Reference',
  admin: 'Admin Portal (Leadership, Approvals & Trainer Mentoring)',
};

function AppContent() {
  const {
    authReady,
    firebaseUser,
    profile,
    selectedPortal,
    needsEmailVerification,
    isPendingApproval,
    isRejected,
    resendVerificationEmail,
    checkEmailVerification,
    refreshProfile,
    signOut,
  } = useAuth();
  const { loading } = useWorkspace();
  const initialRoute = parseHashRoute();
  const [activeView, setActiveView] = useState<AppView>(initialRoute.view);
  const [selectedCaseId, setSelectedCaseId] = useState<string>(
    initialRoute.caseId && SYNTHETIC_CASES.some((c) => c.id === initialRoute.caseId)
      ? initialRoute.caseId
      : SYNTHETIC_CASES[0].id
  );
  const [libraryFocusWeek, setLibraryFocusWeek] = useState<number | 'all'>('all');
  const [checking, setChecking] = useState(false);
  const [verifyMsg, setVerifyMsg] = useState('');
  const [verifyError, setVerifyError] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);

  useEffect(() => {
    const onHashChange = () => {
      const next = parseHashRoute();
      setActiveView(next.view);
      if (next.caseId && SYNTHETIC_CASES.some((c) => c.id === next.caseId)) {
        setSelectedCaseId(next.caseId);
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    const targetHash =
      activeView === 'icsr' ? `#icsr/${encodeURIComponent(selectedCaseId)}` : `#${activeView}`;
    if (window.location.hash !== targetHash) {
      window.history.replaceState(null, '', targetHash);
    }
  }, [activeView, selectedCaseId]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = window.setTimeout(() => setResendCooldown((prev) => Math.max(0, prev - 1)), 1000);
    return () => window.clearTimeout(t);
  }, [resendCooldown]);

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#0F1114] flex items-center justify-center p-6">
        <div className="text-sm font-medium text-[#A3ADBC]">Loading Arzon Vigilance Lab...</div>
      </div>
    );
  }

  // Mandatory Email Verification Gate for Email/Password accounts BEFORE onboarding & approval
  if (firebaseUser && needsEmailVerification) {
    const portalLabel = selectedPortal === 'admin' ? 'Admin' : 'Student';
    return (
      <div className="min-h-screen bg-[#0F1114] text-[#F3F6FA] flex items-center justify-center p-6">
        <div className="max-w-lg w-full bg-[#16191F] border border-[#2A303B] rounded-2xl p-8 space-y-6 text-center">
          <div className="flex justify-center">
            <ArzonBrandLockup theme="dark" fullWallpaper compact />
          </div>
          <div className="w-12 h-12 rounded-2xl mx-auto flex items-center justify-center border bg-[#38BDF8]/12 border-[#38BDF8]/35 text-[#38BDF8]">
            <MailCheck className="w-6 h-6" />
          </div>
          <div className="space-y-2">
            <h1 className="text-xl font-semibold text-[#F3F6FA]">Verify your email address</h1>
            <p className="text-xs text-[#A3ADBC] leading-relaxed">
              We sent a verification link to{' '}
              <strong className="text-[#F3F6FA]">{firebaseUser.email}</strong>. Click the link in your inbox (or spam folder), then confirm below to continue your{' '}
              <strong className="text-[#CBD5E1]">{portalLabel}</strong> profile setup.
            </p>
          </div>

          {verifyMsg && (
            <div className="p-3 rounded-xl bg-[#10B981]/10 border border-[#34D399]/35 text-xs text-[#34D399] flex items-center justify-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{verifyMsg}</span>
            </div>
          )}
          {verifyError && (
            <div className="p-3 rounded-xl bg-[#FB7185]/10 border border-[#FB7185]/35 text-xs text-[#FECDD3]">
              {verifyError}
            </div>
          )}

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3 pt-1">
            <button
              type="button"
              disabled={checking}
              onClick={async () => {
                setChecking(true);
                setVerifyError('');
                setVerifyMsg('');
                try {
                  const res = await checkEmailVerification();
                  if (!res.verified) {
                    setVerifyError(
                      res.error ||
                        'Your email is not verified yet. Please click the verification link sent to your email and try again.'
                    );
                  }
                } finally {
                  setChecking(false);
                }
              }}
              className="btn-tactile inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-[#08111A] bg-[#38BDF8] rounded-lg hover:bg-[#7DD3FC] cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              {checking ? 'Checking...' : 'I Have Verified — Check Status'}
            </button>
            <button
              type="button"
              disabled={checking || resendCooldown > 0}
              onClick={async () => {
                setVerifyError('');
                setVerifyMsg('');
                const res = await resendVerificationEmail();
                if (res.ok) {
                  setVerifyMsg('Verification email sent again. Please check your inbox.');
                  setResendCooldown(60);
                } else {
                  setVerifyError(res.error || 'Unable to resend verification email right now.');
                }
              }}
              className="btn-tactile inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-medium text-[#CBD5E1] bg-[#0F1114] border border-[#2A303B] rounded-lg hover:border-[#38BDF8]/40 cursor-pointer disabled:opacity-50 tabular-nums"
            >
              {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : 'Resend Verification Email'}
            </button>
          </div>

          <button
            type="button"
            onClick={signOut}
            className="btn-tactile inline-flex items-center justify-center gap-1.5 text-xs font-medium text-[#94A3B8] hover:text-[#F3F6FA] cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign out &amp; use another email
          </button>
        </div>
      </div>
    );
  }

  if (!firebaseUser || !profile?.onboardingComplete) {
    return <AuthOnboarding />;
  }

  // Mandatory Approval Gate for ALL new Student and Admin signups
  if (isPendingApproval || isRejected) {
    const isAdminReq = profile.requestedRole === 'admin';
    return (
      <div className="min-h-screen bg-[#0F1114] text-[#F3F6FA] flex items-center justify-center p-6">
        <div className="max-w-lg w-full bg-[#16191F] border border-[#2A303B] rounded-2xl p-8 space-y-6 text-center">
          <div className="flex justify-center">
            <ArzonBrandLockup theme="dark" fullWallpaper compact />
          </div>
          <div
            className={`w-12 h-12 rounded-2xl mx-auto flex items-center justify-center border ${
              isRejected
                ? 'bg-[#FB7185]/12 border-[#FB7185]/35 text-[#FB7185]'
                : 'bg-[#38BDF8]/12 border-[#38BDF8]/35 text-[#38BDF8]'
            }`}
          >
            {isRejected ? <ShieldAlert className="w-6 h-6" /> : <Clock className="w-6 h-6" />}
          </div>
          <div className="space-y-2">
            <h1 className="text-xl font-semibold text-[#F3F6FA]">
              {isRejected
                ? 'Access request not approved'
                : isAdminReq
                ? 'Admin request pending Super Admin approval'
                : 'Student profile pending Admin approval'}
            </h1>
            <p className="text-xs text-[#A3ADBC] leading-relaxed">
              {isRejected
                ? 'Your account request was declined by an administrator. Please contact Arzon Global support if you believe this is a mistake.'
                : isAdminReq
                ? `Hi ${profile.fullName}, your Admin / Trainer profile request is saved securely. One of the 2 Super Admins must approve your access before you can view any student data.`
                : `Hi ${profile.fullName}, your Student profile (${profile.degree} · ${profile.cohort}) is saved securely. An Admin will approve your access shortly so you can begin Week 1.`}
            </p>
            <p className="text-[11px] text-[#7A8597] pt-1">
              This Google account is locked to the <strong className="text-[#CBD5E1]">{isAdminReq ? 'Admin' : 'Student'}</strong> category. Only the Super Admin can change an account&apos;s category.
            </p>
          </div>
          <div className="flex items-center justify-center gap-3 pt-2">
            {!isRejected && (
              <button
                type="button"
                disabled={checking}
                onClick={async () => {
                  setChecking(true);
                  try {
                    await refreshProfile();
                  } finally {
                    setChecking(false);
                  }
                }}
                className="btn-tactile inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#08111A] bg-[#38BDF8] rounded-lg hover:bg-[#7DD3FC] cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                {checking ? 'Checking...' : 'Check Approval Status'}
              </button>
            )}
            <button
              type="button"
              onClick={signOut}
              className="btn-tactile inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-[#CBD5E1] bg-[#0F1114] border border-[#2A303B] rounded-lg hover:border-[#38BDF8]/40 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign out
            </button>
          </div>
        </div>
      </div>
    );
  }

  const handleOpenCase = (caseId: string) => {
    setSelectedCaseId(caseId);
    setActiveView('icsr');
  };

  const handleOpenWeek = (week: number | 'all') => {
    setLibraryFocusWeek(week);
    setActiveView('library');
  };

  return (
    <AppShell
      activeView={activeView}
      onNavigate={setActiveView}
      breadcrumb={
        activeView === 'icsr' ? `ICSR Workbench · ${selectedCaseId}` : BREADCRUMBS[activeView]
      }
    >
      {loading ? (
        <div className="max-w-[1260px] mx-auto space-y-4">
          <div className="h-24 bg-[#16191F] border border-[#2A303B] rounded-xl animate-pulse" />
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <div className="h-44 bg-[#16191F] border border-[#2A303B] rounded-xl animate-pulse" />
            <div className="h-44 bg-[#16191F] border border-[#2A303B] rounded-xl animate-pulse" />
            <div className="h-44 bg-[#16191F] border border-[#2A303B] rounded-xl animate-pulse" />
          </div>
        </div>
      ) : (
        <Suspense
          fallback={
            <div className="max-w-[1260px] mx-auto space-y-4">
              <div className="h-24 bg-[#16191F] border border-[#2A303B] rounded-xl animate-pulse" />
              <div className="h-64 bg-[#16191F] border border-[#2A303B] rounded-xl animate-pulse" />
            </div>
          }
        >
          {activeView === 'overview' ? (
            <OverviewDashboard
              onNavigate={setActiveView}
              onOpenCase={handleOpenCase}
              onOpenWeek={handleOpenWeek}
            />
          ) : activeView === 'library' ? (
            <CaseLibrary
              onOpenCase={handleOpenCase}
              initialWeek={libraryFocusWeek}
              onClearInitialWeek={() => setLibraryFocusWeek('all')}
            />
          ) : activeView === 'icsr' ? (
            <IcsrWorkbench
              selectedCaseId={selectedCaseId}
              onSelectCase={setSelectedCaseId}
              onOpenLibrary={() => setActiveView('library')}
            />
          ) : activeView === 'literature' ? (
            <LiteratureDesk onOpenCase={handleOpenCase} onNavigate={setActiveView} />
          ) : activeView === 'ops' ? (
            <OpsQualityDesk onNavigate={setActiveView} />
          ) : activeView === 'assessment' ? (
            <AssessmentHub onOpenCase={handleOpenCase} />
          ) : activeView === 'guide' ? (
            <PlatformGuide onNavigate={setActiveView} />
          ) : (
            <OrgAdminPortal />
          )}
        </Suspense>
      )}
    </AppShell>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <WorkspaceProvider>
          <AppContent />
        </WorkspaceProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}
