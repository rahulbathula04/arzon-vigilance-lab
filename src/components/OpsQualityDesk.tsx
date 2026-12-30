import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Download,
  Lightbulb,
  Lock,
  Plus,
  Printer,
  Save,
} from 'lucide-react';
import { useWorkspace } from '../contexts/WorkspaceContext';
import { PROJECT_DELIVERABLES } from '../data/curriculum';
import { downloadTextFile } from '../lib/pvEngine';
import type {
  AppView,
  OpsCapaEntry,
  OpsQcErrorEntry,
  OpsQualityWorkspaceState,
  OpsQueryLogEntry,
  OpsQueueItem,
} from '../types/pv';

type OpsTab = 'queue' | 'queries' | 'recon' | 'qc' | 'capa' | 'handover';

export function OpsQualityDesk({ onNavigate }: { onNavigate?: (v: AppView) => void }) {
  const {
    ops,
    saveOps,
    isProject2Unlocked,
    isProject3Unlocked,
    project3LockReason,
    screenedLitCount,
    totalLitCount,
  } = useWorkspace();
  const [draft, setDraft] = useState<OpsQualityWorkspaceState>(ops);
  useEffect(() => {
    setDraft(ops);
  }, [ops]);
  const [tab, setTab] = useState<OpsTab>('queue');
  const [saving, setSaving] = useState(false);

  // Add Query form
  const [qCaseRef, setQCaseRef] = useState('AZN-2026-1005');
  const [qAttempt, setQAttempt] = useState<1 | 2 | 3>(1);
  const [qText, setQText] = useState('');

  // Add QC Error form
  const [qcCaseRef, setQcCaseRef] = useState('AZN-2026-1005');
  const [qcField, setQcField] = useState('');
  const [qcSeverity, setQcSeverity] = useState<'Critical' | 'Major' | 'Minor'>('Major');
  const [qcDesc, setQcDesc] = useState('');
  const [qcFix, setQcFix] = useState('');
  const [qcRoot, setQcRoot] = useState('');

  // Add CAPA form
  const [capaTitle, setCapaTitle] = useState('');
  const [capaClass, setCapaClass] = useState<'Critical' | 'Major' | 'Minor'>('Major');
  const [capaRoot, setCapaRoot] = useState('');
  const [capaCorrective, setCapaCorrective] = useState('');
  const [capaPreventive, setCapaPreventive] = useState('');
  const [capaDue, setCapaDue] = useState('2027-01-15');

const OPS_STEPS: Array<{ id: OpsTab; label: string; guide: string }> = [
  { id: 'queue', label: '1. Case Tracker (SLA)', guide: 'Review every live safety case below. SLA (Service Level Agreement / Reporting Deadline) marks overdue items — update status once resolved.' },
  { id: 'queries', label: '2. Follow-Up Log', guide: 'Draft targeted Attempt 1–3 follow-up questions for missing case details (dose, onset date, outcome, or labs).' },
  { id: 'recon', label: '3. Reconciliation', guide: 'Verify source-to-database counts match. Add a discrepancy explanation and check Reconciled for each check.' },
  { id: 'qc', label: '4. QC (Quality Check) Log', guide: 'Document quality errors caught during review, fix the value, record root cause, and mark Verified.' },
  { id: 'capa', label: '5. CAPA (Corrective & Preventive Action)', guide: 'Prevent repeated errors by adding a Corrective (fix cause) and Preventive (stop recurrence) action plan.' },
  { id: 'handover', label: '6. Handover Summary', guide: 'Click Auto-Compile from Queue to build your shift handover brief, then save and print/export for interviews.' },
];

const QUERY_TEMPLATE = 'Kindly confirm exact therapy start date, suspect dose, event resolution date, and relevant lab values (LFTs/ECG) to complete seriousness and causality assessment.';
const CAPA_TEMPLATE = {
  title: 'Recurring missing onset date on consumer helpline intake forms',
  root: 'Intake script lacked mandatory prompt for symptom start date before call closure.',
  corrective: 'Updated helpline checklist and issued follow-up Attempt 1 query for affected cases.',
  preventive: 'Add mandatory validation reminder + monthly spot-QC of 10% consumer intake calls.',
};

  const metrics = useMemo(() => {
    const totalCases = draft.queue.length;
    const overdue = draft.queue.filter((i) => i.status === 'Overdue').length;
    const onTimePct = totalCases ? Math.round(((totalCases - overdue) / totalCases) * 100) : 100;
    const openQueries = draft.queries.filter((q) => q.status === 'Open' || q.status === 'No Response').length;
    const openQc = draft.qcErrors.filter((e) => e.status === 'Open').length;
    const reconDone = draft.reconciliation.filter((r) => r.reconciled).length;
    const reconTotal = draft.reconciliation.length;
    const deskDone: Record<OpsTab, boolean> = {
      queue: overdue === 0,
      queries: draft.queries.length >= 2,
      recon: reconTotal > 0 && reconDone === reconTotal,
      qc: draft.qcErrors.length > 0 && openQc === 0,
      capa: draft.capas.length >= 2,
      handover: draft.handoverNotes.trim().length > 40,
    };
    const completedDesks = Object.values(deskDone).filter(Boolean).length;
    const opsWeightEarned = Math.min(
      20,
      Math.round(
        (Math.min(1, reconDone / Math.max(1, reconTotal)) * 0.3 +
          Math.min(1, (draft.qcErrors.length - openQc) / Math.max(1, draft.qcErrors.length)) * 0.25 +
          Math.min(1, draft.capas.length / 2) * 0.25 +
          (deskDone.handover ? 0.2 : 0)) *
          20
      )
    );
    return { totalCases, overdue, onTimePct, openQueries, openQc, reconDone, deskDone, completedDesks, opsWeightEarned };
  }, [draft]);

  const currentStepIdx = OPS_STEPS.findIndex((s) => s.id === tab);
  const currentStep = OPS_STEPS[currentStepIdx];
  const nextStep = currentStepIdx < OPS_STEPS.length - 1 ? OPS_STEPS[currentStepIdx + 1] : null;

  const getSlaBadge = (dueDate: string, status: OpsQueueItem['status']) => {
    if (status === 'Submitted') return { label: 'Closed', cls: 'text-[#34D399]' };
    const dueTs = Date.parse(dueDate);
    if (Number.isNaN(dueTs)) return { label: '—', cls: 'text-[#7A8597]' };
    const daysLeft = Math.ceil((dueTs - Date.now()) / (1000 * 60 * 60 * 24));
    if (status === 'Overdue' || daysLeft < 0) return { label: `${Math.abs(daysLeft)}d overdue`, cls: 'text-[#FB7185] font-semibold' };
    if (daysLeft <= 2) return { label: `${daysLeft}d left`, cls: 'text-[#FBBF24] font-semibold' };
    return { label: `${daysLeft}d left`, cls: 'text-[#34D399]' };
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await saveOps(draft);
    } finally {
      setSaving(false);
    }
  };

  const generateHandover = () => {
    const lines = [
      `SHIFT HANDOVER SUMMARY — ${new Date().toISOString().slice(0, 10)}`,
      `Active Cases in Queue: ${metrics.totalCases} | Overdue SLA: ${metrics.overdue} | On-Time Rate: ${metrics.onTimePct}%`,
      `Open Follow-Up Queries: ${metrics.openQueries} | Open QC Findings: ${metrics.openQc} | CAPAs Tracked: ${draft.capas.length}`,
      `Reconciliation Complete: ${metrics.reconDone}/${draft.reconciliation.length}`,
      '',
      'PRIORITY ITEMS FOR NEXT SHIFT:',
      ...draft.queue
        .filter((q) => q.status === 'Overdue' || q.qcFlag)
        .map((q) => `- ${q.caseRef} (${q.drugEvent}): Status=${q.status}, Missing=${q.missingDetails}, Flag=${q.qcFlag || 'SLA'}`),
      '',
      'OPEN QUERIES:',
      ...draft.queries
        .filter((q) => q.status === 'Open' || q.status === 'No Response')
        .map((q) => `- ${q.caseRef} [Attempt ${q.attempt}]: ${q.question} (Due ${q.dueDate})`),
    ];
    setDraft((prev) => ({ ...prev, handoverNotes: lines.join('\n') }));
  };

  const exportQueueCsv = () => {
    const header = 'CaseRef,DrugEvent,Source,Country,DayZero,DueDate,Seriousness,Status,Owner,MissingDetails\n';
    const esc = (s: string) => {
      const raw = String(s || '');
      const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
      return `"${safe.replace(/"/g, '""')}"`;
    };
    const body = draft.queue
      .map((i) =>
        [i.caseRef, esc(i.drugEvent), esc(i.source), i.country, i.dayZero, i.dueDate, i.seriousness, i.status, esc(i.owner), esc(i.missingDetails)].join(',')
      )
      .join('\n');
    downloadTextFile('Arzons_PV_Tool_Project2_PV_Ops_Queue.csv', header + body, 'text/csv');
  };

  const inputCls = 'px-3 py-2 text-xs border border-[#2A303B] rounded-lg bg-[#0F1114] text-[#F3F6FA] placeholder-[#7A8597] focus:border-[#38BDF8] focus:outline-none';

  if (!isProject3Unlocked) {
    const targetView: AppView = isProject2Unlocked ? 'literature' : 'library';
    const targetLabel = isProject2Unlocked
      ? `Continue Project 1 (${screenedLitCount}/${totalLitCount} Articles)`
      : 'Go to ICSR Workbench (12-Week Task)';
    return (
      <div className="max-w-2xl mx-auto py-12">
        <div className="bg-[#16191F] border border-[#2A303B] rounded-2xl p-8 text-center space-y-5">
          <div className="w-12 h-12 rounded-2xl bg-[#38BDF8]/12 border border-[#38BDF8]/30 text-[#38BDF8] flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6" />
          </div>
          <div className="space-y-2">
            <p className="text-[11px] font-mono uppercase tracking-wider text-[#38BDF8]">
              Project 02 Locked · Sequential Program Gate
            </p>
            <h1 className="text-xl font-semibold text-[#F3F6FA]">
              PV Operations &amp; Quality Desk (CAPA, SLA &amp; QC)
            </h1>
            <p className="text-sm text-[#A3ADBC] leading-relaxed max-w-lg mx-auto">
              {project3LockReason}
            </p>
          </div>
          <div className="p-4 rounded-xl bg-[#0F1114] border border-[#2A303B] text-left text-xs text-[#CBD5E1] space-y-1.5">
            <p className="font-semibold text-[#F3F6FA]">What unlocks here:</p>
            <p>
              Practise live drug-safety team operations: <strong>SLA</strong> (Service Level Agreement / Reporting Deadline) clocks, Attempt 1–3 follow-up queries, <strong>QC</strong> (Quality Check) error correction, and <strong>CAPA</strong> (Corrective &amp; Preventive Action) plans.
            </p>
          </div>
          {onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate(targetView)}
              className="btn-tactile inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-[#08111A] bg-[#38BDF8] rounded-lg hover:bg-[#7DD3FC] cursor-pointer"
            >
              {targetLabel}
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-[1440px] mx-auto space-y-5">
      {/* Clean Architectural Header (No AI background photo) */}
      <div
        className="no-print relative overflow-hidden border border-[#2A303B] rounded-2xl"
        style={{
          background:
            'radial-gradient(ellipse 65% 110% at 88% 20%, rgba(16,185,129,0.12), transparent 62%), radial-gradient(ellipse 50% 90% at 15% 100%, rgba(56,189,248,0.08), transparent 65%), linear-gradient(120deg, #10141A 0%, #161B23 100%)',
        }}
      >
        <div className="relative p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-mono text-[#38BDF8] mb-1">
              Project 02 · 20% Assessment Weight
            </p>
            <h1 className="text-2xl font-semibold text-[#F3F6FA]">
              PV Operations &amp; Quality Desk
            </h1>
            <p className="text-xs text-[#CBD5E1] mt-1">
              Track SLA (Service Level Agreement) deadlines, Attempt 1–3 queries, QC (Quality Check) findings, and CAPA (Corrective &amp; Preventive Action) closure.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={exportQueueCsv}
              className="btn-tactile inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#F3F6FA] bg-[#0F1114]/90 border border-white/15 rounded-lg hover:border-[#38BDF8]/50 cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Export Tracker CSV
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="btn-tactile inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#08111A] bg-[#38BDF8] rounded-lg hover:bg-[#7DD3FC] cursor-pointer whitespace-nowrap disabled:opacity-60"
            >
              <Save className="w-3.5 h-3.5" />
              {saving ? 'Saving...' : 'Save Ops Desk'}
            </button>
          </div>
        </div>
      </div>

      {/* Live Computed Operational Metrics + Project 2 Readiness */}
      <div className="no-print grid grid-cols-2 lg:grid-cols-5 bg-[#16191F] border border-[#2A303B] rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-[#2A303B]">
        <div className="p-4">
          <p className="text-xs text-[#A3ADBC]">Desk Progress</p>
          <p className="font-mono text-2xl font-semibold text-[#38BDF8] tabular-nums mt-0.5">
            {metrics.completedDesks} / 6
          </p>
          <p className="text-[11px] text-[#7A8597]">Score: {metrics.opsWeightEarned} / 20%</p>
        </div>
        <div className="p-4">
          <p className="text-xs text-[#A3ADBC]">SLA Compliance</p>
          <p className="font-mono text-2xl font-semibold text-[#F3F6FA] tabular-nums mt-0.5">{metrics.onTimePct}%</p>
          <p className="text-[11px] text-[#7A8597]">{metrics.overdue} overdue case(s)</p>
        </div>
        <div className="p-4">
          <p className="text-xs text-[#A3ADBC]">Open Queries</p>
          <p className="font-mono text-2xl font-semibold text-[#F3F6FA] tabular-nums mt-0.5">{metrics.openQueries}</p>
          <p className="text-[11px] text-[#7A8597]">{draft.queries.length} total logged</p>
        </div>
        <div className="p-4">
          <p className="text-xs text-[#A3ADBC]">Open QC Errors</p>
          <p className="font-mono text-2xl font-semibold text-[#FBBF24] tabular-nums mt-0.5">{metrics.openQc}</p>
          <p className="text-[11px] text-[#7A8597]">{draft.qcErrors.length} total logged</p>
        </div>
        <div className="p-4">
          <p className="text-xs text-[#A3ADBC]">Reconciliation</p>
          <p className="font-mono text-2xl font-semibold text-[#34D399] tabular-nums mt-0.5">
            {metrics.reconDone} / {draft.reconciliation.length}
          </p>
          <p className="text-[11px] text-[#7A8597]">{draft.capas.length} CAPA(s) active</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="bg-[#16191F] border border-[#2A303B] rounded-xl overflow-hidden print-full">
        <div className="no-print border-b border-white/[0.08] overflow-x-auto bg-[#12151A]">
          <div className="flex items-center px-3 py-2 gap-1 min-w-max">
            {OPS_STEPS.map((t) => {
              const done = metrics.deskDone[t.id];
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`btn-tactile inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
                    tab === t.id ? 'bg-[#38BDF8] text-[#08111A] font-semibold' : 'text-[#A3ADBC] hover:text-[#F3F6FA] hover:bg-white/[0.05]'
                  }`}
                >
                  {done && <CheckCircle2 className={`w-3.5 h-3.5 ${tab === t.id ? 'text-[#08111A]' : 'text-[#34D399]'}`} />}
                  {t.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Guided Task Strip for Active Desk */}
        <div className="no-print px-5 py-3 bg-[#101A26]/70 border-b border-white/[0.06] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2 text-xs text-[#CBD5E1]">
            <Lightbulb className="w-4 h-4 text-[#38BDF8] shrink-0 mt-0.5" />
            <span>{currentStep.guide}</span>
          </div>
          {nextStep && (
            <button
              type="button"
              onClick={() => setTab(nextStep.id)}
              className="btn-tactile inline-flex items-center gap-1 px-3 py-1.5 text-[11px] font-semibold text-[#38BDF8] bg-[#0F1114] border border-[#38BDF8]/35 rounded-lg hover:bg-[#38BDF8]/10 cursor-pointer whitespace-nowrap shrink-0"
            >
              Next: {nextStep.label}
              <ArrowRight className="w-3 h-3" />
            </button>
          )}
        </div>

        <div key={tab} className="view-enter p-5">
          {tab === 'queue' && (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-white/[0.08] text-[#7A8597]">
                  <tr>
                    <th className="py-2.5 pr-3 font-semibold">Case Ref</th>
                    <th className="py-2.5 px-3 font-semibold">Drug · Event</th>
                    <th className="py-2.5 px-3 font-semibold">Day Zero / Due</th>
                    <th className="py-2.5 px-3 font-semibold">Missing / Flag</th>
                    <th className="py-2.5 pl-3 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {draft.queue.map((row, idx) => (
                    <tr key={row.id} className="hover:bg-[#1E232B]/60 transition-colors">
                      <td className="py-3 pr-3 font-mono text-[#38BDF8] whitespace-nowrap">{row.caseRef}</td>
                      <td className="py-3 px-3">
                        <p className="font-medium text-[#F3F6FA]">{row.drugEvent}</p>
                        <p className="text-[11px] text-[#7A8597]">{row.source} · {row.country} · {row.seriousness}</p>
                      </td>
                      <td className="py-3 px-3 font-mono tabular-nums whitespace-nowrap text-[#CBD5E1]">
                        {(() => {
                          const sla = getSlaBadge(row.dueDate, row.status);
                          return (
                            <div>
                              <span>{row.dayZero} → {row.dueDate}</span>
                              <p className={`text-[10px] inline-flex items-center gap-1 ml-2 ${sla.cls}`}>
                                {sla.label.includes('overdue') && <AlertTriangle className="w-3 h-3" />}
                                {sla.label}
                              </p>
                            </div>
                          );
                        })()}
                      </td>
                      <td className="py-3 px-3 text-[#A3ADBC]">
                        {row.missingDetails}
                        {row.qcFlag && <span className="ml-2 font-semibold text-[#FB7185]">· {row.qcFlag}</span>}
                      </td>
                      <td className="py-3 pl-3">
                        <select
                          value={row.status}
                          onChange={(e) => {
                            const next = [...draft.queue];
                            next[idx] = { ...row, status: e.target.value as OpsQueueItem['status'] };
                            setDraft((p) => ({ ...p, queue: next }));
                          }}
                          className="px-2 py-1 text-xs border border-[#2A303B] rounded bg-[#0F1114] text-[#F3F6FA]"
                        >
                          {['Intake', 'Data Entry', 'Pending Follow-Up', 'QC In Review', 'Submitted', 'Overdue'].map((s) => (
                            <option key={s} value={s}>{s}</option>
                          ))}
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {tab === 'queries' && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                <input value={qCaseRef} onChange={(e) => setQCaseRef(e.target.value)} placeholder="Case Ref" className={`sm:col-span-2 font-mono ${inputCls}`} />
                <select value={qAttempt} onChange={(e) => setQAttempt(Number(e.target.value) as 1 | 2 | 3)} className={`sm:col-span-2 ${inputCls}`}>
                  <option value={1}>Attempt 1</option>
                  <option value={2}>Attempt 2</option>
                  <option value={3}>Attempt 3 (Final)</option>
                </select>
                <input value={qText} onChange={(e) => setQText(e.target.value)} placeholder="Targeted follow-up question for reporter..." className={`sm:col-span-6 ${inputCls}`} />
                <button
                  type="button"
                  onClick={() => {
                    if (!qText.trim()) return;
                    const entry: OpsQueryLogEntry = {
                      id: `QRY-${Date.now()}`,
                      caseRef: qCaseRef,
                      attempt: qAttempt,
                      question: qText.trim(),
                      sentDate: new Date().toISOString().slice(0, 10),
                      dueDate: '2027-01-05',
                      status: 'Open',
                    };
                    setDraft((p) => ({ ...p, queries: [entry, ...p.queries] }));
                    setQText('');
                  }}
                  className="btn-tactile sm:col-span-2 inline-flex items-center justify-center gap-1 px-3 py-2 text-xs font-semibold text-[#08111A] bg-[#38BDF8] rounded-lg hover:bg-[#7DD3FC] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Add
                </button>
                <div className="sm:col-span-12 flex justify-end">
                  <button
                    type="button"
                    onClick={() => setQText(QUERY_TEMPLATE)}
                    className="text-[11px] font-medium text-[#38BDF8] hover:text-[#7DD3FC] cursor-pointer"
                  >
                    Insert sample PV query wording
                  </button>
                </div>
              </div>
              <div className="divide-y divide-white/[0.06] border border-[#2A303B] bg-[#0F1114] rounded-lg">
                {draft.queries.map((q, idx) => (
                  <div key={q.id} className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                    <div>
                      <p className="font-mono text-[#38BDF8]">{q.caseRef} · Attempt {q.attempt} · Sent {q.sentDate} · Due {q.dueDate}</p>
                      <p className="text-[#F3F6FA] mt-1">{q.question}</p>
                    </div>
                    <select
                      value={q.status}
                      onChange={(e) => {
                        const next = [...draft.queries];
                        next[idx] = { ...q, status: e.target.value as OpsQueryLogEntry['status'] };
                        setDraft((p) => ({ ...p, queries: next }));
                      }}
                      className="px-2.5 py-1.5 text-xs border border-[#2A303B] rounded bg-[#16191F] text-[#F3F6FA] shrink-0"
                    >
                      {['Open', 'Responded', 'No Response', 'Closed'].map((s) => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'recon' && (
            <div className="space-y-3">
              {draft.reconciliation.map((r, idx) => (
                <div key={r.id} className="p-4 border border-[#2A303B] bg-[#0F1114] rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs">
                  <div className="flex-1">
                    <p className="font-semibold text-[#F3F6FA]">{r.check}</p>
                    <p className="font-mono text-[#A3ADBC] tabular-nums mt-0.5">
                      Source Count: {r.sourceCount} · Database Count: {r.dbCount} · Variance: {r.sourceCount - r.dbCount}
                    </p>
                    <input
                      value={r.discrepancyNote}
                      onChange={(e) => {
                        const next = [...draft.reconciliation];
                        next[idx] = { ...r, discrepancyNote: e.target.value };
                        setDraft((p) => ({ ...p, reconciliation: next }));
                      }}
                      className="w-full mt-2 px-2.5 py-1.5 text-xs border border-[#2A303B] rounded bg-[#16191F] text-[#F3F6FA]"
                    />
                  </div>
                  <label className="flex items-center gap-2 font-semibold cursor-pointer shrink-0">
                    <input
                      type="checkbox"
                      checked={r.reconciled}
                      onChange={(e) => {
                        const next = [...draft.reconciliation];
                        next[idx] = { ...r, reconciled: e.target.checked };
                        setDraft((p) => ({ ...p, reconciliation: next }));
                      }}
                      className="accent-[#34D399]"
                    />
                    <span className={r.reconciled ? 'text-[#34D399]' : 'text-[#FBBF24]'}>
                      {r.reconciled ? 'Reconciled' : 'Pending'}
                    </span>
                  </label>
                </div>
              ))}
            </div>
          )}

          {tab === 'qc' && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input value={qcCaseRef} onChange={(e) => setQcCaseRef(e.target.value)} placeholder="Case Ref" className={`font-mono ${inputCls}`} />
                <input value={qcField} onChange={(e) => setQcField(e.target.value)} placeholder="Field (e.g. Seriousness, MedDRA PT)" className={inputCls} />
                <select value={qcSeverity} onChange={(e) => setQcSeverity(e.target.value as 'Critical' | 'Major' | 'Minor')} className={inputCls}>
                  <option value="Critical">Critical Error</option>
                  <option value="Major">Major Error</option>
                  <option value="Minor">Minor Error</option>
                </select>
                <input value={qcDesc} onChange={(e) => setQcDesc(e.target.value)} placeholder="Error description..." className={`sm:col-span-2 ${inputCls}`} />
                <input value={qcFix} onChange={(e) => setQcFix(e.target.value)} placeholder="Corrected value..." className={inputCls} />
                <input value={qcRoot} onChange={(e) => setQcRoot(e.target.value)} placeholder="Root cause..." className={`sm:col-span-2 ${inputCls}`} />
                <button
                  type="button"
                  onClick={() => {
                    if (!qcField.trim() || !qcDesc.trim()) return;
                    const item: OpsQcErrorEntry = {
                      id: `QC-${Date.now()}`,
                      caseRef: qcCaseRef,
                      field: qcField.trim(),
                      severity: qcSeverity,
                      errorDescription: qcDesc.trim(),
                      correctedValue: qcFix.trim() || 'Pending correction',
                      rootCause: qcRoot.trim() || 'Under review',
                      status: 'Open',
                    };
                    setDraft((p) => ({ ...p, qcErrors: [item, ...p.qcErrors] }));
                    setQcField(''); setQcDesc(''); setQcFix(''); setQcRoot('');
                  }}
                  className="btn-tactile inline-flex items-center justify-center gap-1 px-3 py-2 text-xs font-semibold text-[#08111A] bg-[#38BDF8] rounded-lg hover:bg-[#7DD3FC] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Log QC Error
                </button>
              </div>

              <div className="divide-y divide-white/[0.06] border border-[#2A303B] bg-[#0F1114] rounded-lg">
                {draft.qcErrors.map((err, idx) => (
                  <div key={err.id} className="p-3.5 flex flex-col sm:flex-row sm:items-start justify-between gap-3 text-xs">
                    <div className="space-y-1">
                      <p className="font-semibold text-[#F3F6FA]">
                        <span className="font-mono text-[#38BDF8] mr-2">{err.caseRef}</span>
                        {err.field}
                        <span className={`ml-2 ${err.severity === 'Critical' ? 'text-[#FB7185]' : err.severity === 'Major' ? 'text-[#FBBF24]' : 'text-[#7A8597]'}`}>
                          · {err.severity}
                        </span>
                      </p>
                      <p className="text-[#CBD5E1]">{err.errorDescription}</p>
                      <p className="text-[11px] text-[#7A8597]">Fix: {err.correctedValue} · Root cause: {err.rootCause}</p>
                    </div>
                    <select
                      value={err.status}
                      onChange={(e) => {
                        const next = [...draft.qcErrors];
                        next[idx] = { ...err, status: e.target.value as OpsQcErrorEntry['status'] };
                        setDraft((p) => ({ ...p, qcErrors: next }));
                      }}
                      className="px-2.5 py-1.5 text-xs border border-[#2A303B] rounded bg-[#16191F] text-[#F3F6FA] shrink-0"
                    >
                      {['Open', 'Corrected', 'Verified'].map((s) => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'capa' && (
            <div className="space-y-5">
              <div className="p-4 border border-[#2A303B] rounded-lg bg-[#0F1114] space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-[#F3F6FA]">New Deviation &amp; CAPA Record</p>
                  <button
                    type="button"
                    onClick={() => {
                      setCapaTitle(CAPA_TEMPLATE.title);
                      setCapaRoot(CAPA_TEMPLATE.root);
                      setCapaCorrective(CAPA_TEMPLATE.corrective);
                      setCapaPreventive(CAPA_TEMPLATE.preventive);
                    }}
                    className="text-[11px] font-medium text-[#38BDF8] hover:text-[#7DD3FC] cursor-pointer"
                  >
                    Load realistic CAPA example
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input value={capaTitle} onChange={(e) => setCapaTitle(e.target.value)} placeholder="Deviation issue title..." className={`sm:col-span-2 ${inputCls}`} />
                  <select value={capaClass} onChange={(e) => setCapaClass(e.target.value as 'Critical' | 'Major' | 'Minor')} className={inputCls}>
                    <option value="Critical">Critical</option>
                    <option value="Major">Major</option>
                    <option value="Minor">Minor</option>
                  </select>
                  <input value={capaRoot} onChange={(e) => setCapaRoot(e.target.value)} placeholder="Root cause..." className={`sm:col-span-3 ${inputCls}`} />
                  <input value={capaCorrective} onChange={(e) => setCapaCorrective(e.target.value)} placeholder="Corrective action (fix root cause)..." className={`sm:col-span-2 ${inputCls}`} />
                  <input type="date" value={capaDue} onChange={(e) => setCapaDue(e.target.value)} className={`font-mono ${inputCls}`} />
                  <input value={capaPreventive} onChange={(e) => setCapaPreventive(e.target.value)} placeholder="Preventive action (prevent recurrence)..." className={`sm:col-span-2 ${inputCls}`} />
                  <button
                    type="button"
                    onClick={() => {
                      if (!capaTitle.trim()) return;
                      const entry: OpsCapaEntry = {
                        id: `CAPA-${Date.now()}`,
                        deviationRef: `DEV-2026-0${draft.capas.length + 20}`,
                        issueTitle: capaTitle.trim(),
                        classification: capaClass,
                        rootCause: capaRoot.trim(),
                        correction: 'Immediate case remediation documented.',
                        correctiveAction: capaCorrective.trim(),
                        preventiveAction: capaPreventive.trim(),
                        owner: 'Student Trainee',
                        dueDate: capaDue,
                        status: 'Open',
                      };
                      setDraft((p) => ({ ...p, capas: [entry, ...p.capas] }));
                      setCapaTitle(''); setCapaRoot(''); setCapaCorrective(''); setCapaPreventive('');
                    }}
                    className="btn-tactile inline-flex items-center justify-center gap-1 px-3 py-2 text-xs font-semibold text-[#08111A] bg-[#38BDF8] rounded-lg hover:bg-[#7DD3FC] cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add CAPA
                  </button>
                </div>
              </div>

              <div className="space-y-3">
                {draft.capas.map((c) => (
                  <div key={c.id} className="p-4 border border-[#2A303B] bg-[#0F1114] rounded-lg text-xs space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-semibold text-[#F3F6FA]">
                        <span className="font-mono text-[#38BDF8] mr-2">{c.deviationRef}</span>
                        {c.issueTitle}
                      </p>
                      <span className="font-semibold text-[#A3ADBC] whitespace-nowrap">{c.classification} · Due {c.dueDate}</span>
                    </div>
                    <p className="text-[#CBD5E1]"><strong className="text-[#F3F6FA]">Root Cause:</strong> {c.rootCause || '—'}</p>
                    <p className="text-[#CBD5E1]"><strong className="text-[#F3F6FA]">Corrective Action:</strong> {c.correctiveAction || '—'}</p>
                    <p className="text-[#CBD5E1]"><strong className="text-[#F3F6FA]">Preventive Action:</strong> {c.preventiveAction || '—'}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'handover' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-[#A3ADBC]">Compile an operational shift handover summarizing SLA priorities, open queries, and QC items.</p>
                <div className="no-print flex items-center gap-2">
                  <button
                    type="button"
                    onClick={generateHandover}
                    className="btn-tactile inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#38BDF8] bg-[#38BDF8]/10 border border-[#38BDF8]/35 rounded-lg hover:bg-[#38BDF8]/20 cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Auto-Compile from Queue
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="btn-tactile inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#CBD5E1] bg-[#0F1114] border border-[#2A303B] rounded-lg hover:border-[#38BDF8]/50 cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    Print Handover
                  </button>
                </div>
              </div>
              <textarea
                rows={12}
                value={draft.handoverNotes}
                onChange={(e) => setDraft((p) => ({ ...p, handoverNotes: e.target.value }))}
                placeholder="Click Auto-Compile from Queue or write your shift handover summary..."
                className="w-full px-4 py-3 text-xs font-mono leading-relaxed border border-[#2A303B] rounded-lg bg-[#0F1114] text-[#F3F6FA] placeholder-[#7A8597] focus:border-[#38BDF8] focus:outline-none"
              />
            </div>
          )}
        </div>
      </div>

      {/* Project 2 Deliverables Checklist */}
      <details className="no-print bg-[#16191F] border border-[#2A303B] rounded-xl p-4">
        <summary className="text-xs font-semibold text-[#F3F6FA] cursor-pointer flex items-center justify-between gap-3">
          <span>Project 2 Deliverables Checklist ({PROJECT_DELIVERABLES.project3.length} brochure requirements)</span>
          <span className="text-[11px] font-normal text-[#7A8597]">Click to expand</span>
        </summary>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 mt-4 pt-3 border-t border-white/[0.08]">
          {PROJECT_DELIVERABLES.project3.map((item, i) => (
            <div key={item} className="flex items-start gap-2 text-xs text-[#CBD5E1]">
              <span className="font-mono text-[11px] text-[#38BDF8] tabular-nums">0{i + 1}</span>
              <span>{item}</span>
            </div>
          ))}
        </div>
      </details>
    </div>
  );
}
