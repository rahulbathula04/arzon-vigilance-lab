import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Code2,
  Download,
  FolderOpen,
  Lock,
  Plus,
  Printer,
  RotateCcw,
  Save,
  Trash2,
} from 'lucide-react';
import { TerminologyLookupWidget } from './TerminologyLookupWidget';
import { useWorkspace } from '../contexts/WorkspaceContext';
import { SYNTHETIC_CASES } from '../data/cases';
import { NARANJO_QUESTIONS, PROJECT_DELIVERABLES } from '../data/curriculum';
import {
  addDays,
  computeNaranjoScore,
  createBlankIcsrPayload,
  downloadTextFile,
  generateE2bR3TrainingXml,
} from '../lib/pvEngine';
import type {
  CaseGradeResult,
  ExpectednessStatus,
  IcsrPayload,
  SeriousnessCriterion,
  WhoUmcCategory,
} from '../types/pv';

type WorkTab =
  | 'validity'
  | 'duplicate'
  | 'entry'
  | 'coding'
  | 'assessment'
  | 'narrative'
  | 'followup'
  | 'qc';

const WORK_TABS: { id: WorkTab; label: string }[] = [
  { id: 'validity', label: '1. Validity' },
  { id: 'duplicate', label: '2. Duplicate' },
  { id: 'entry', label: '3. Data Entry' },
  { id: 'coding', label: '4. Coding' },
  { id: 'assessment', label: '5. Assessment' },
  { id: 'narrative', label: '6. Narrative' },
  { id: 'followup', label: '7. Follow-Up' },
  { id: 'qc', label: '8. QC & XML' },
];

const SERIOUSNESS_OPTIONS: SeriousnessCriterion[] = [
  'Death',
  'Life-threatening',
  'Hospitalization',
  'Disability',
  'Congenital Anomaly',
  'Important Medical Event',
];

const WHO_UMC_OPTIONS: WhoUmcCategory[] = [
  'Certain',
  'Probable/Likely',
  'Possible',
  'Unlikely',
  'Conditional/Unclassified',
  'Unassessable/Unclassifiable',
];

export function IcsrWorkbench({
  selectedCaseId,
  onSelectCase,
  onOpenLibrary,
}: {
  selectedCaseId: string;
  onSelectCase: (id: string) => void;
  onOpenLibrary?: () => void;
}) {
  const { caseWorks, saveCaseWork, isWeekUnlocked, unlockedWeek, weekProgress, minPassAccuracy, getNextUnlockedCaseId } = useWorkspace();
  const activeCase = useMemo(
    () => SYNTHETIC_CASES.find((c) => c.id === selectedCaseId) || SYNTHETIC_CASES[0],
    [selectedCaseId]
  );
  const activeUnlocked = isWeekUnlocked(activeCase.weekNumber);
  const nextCaseId = getNextUnlockedCaseId(activeCase.id);
  const activeWeekInfo = weekProgress[unlockedWeek];
  const currentCaseWeekInfo = weekProgress[activeCase.weekNumber];

  const [sourceTab, setSourceTab] = useState<'source' | 'smpc' | 'clock'>('source');
  const [workTab, setWorkTab] = useState<WorkTab>('validity');
  const [payload, setPayload] = useState<IcsrPayload>(() =>
    caseWorks[activeCase.id]?.payload || createBlankIcsrPayload(activeCase)
  );
  const [grade, setGrade] = useState<CaseGradeResult | undefined>(
    caseWorks[activeCase.id]?.grade
  );
  const [saving, setSaving] = useState(false);
  const [showXml, setShowXml] = useState(false);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    const saved = caseWorks[activeCase.id];
    setPayload(saved?.payload || createBlankIcsrPayload(activeCase));
    setGrade(saved?.grade);
    setDirty(false);
    setShowXml(false);
    setWorkTab('validity');
  }, [activeCase.id]);

  useEffect(() => {
    if (dirty) return;
    const saved = caseWorks[activeCase.id];
    if (saved) {
      setPayload(saved.payload);
      setGrade(saved.grade);
    }
  }, [caseWorks, activeCase.id, dirty]);

  const update = <K extends keyof IcsrPayload>(field: K, value: IcsrPayload[K]) => {
    setPayload((prev) => ({ ...prev, [field]: value }));
    setDirty(true);
  };

  const toggleSeriousness = (crit: SeriousnessCriterion) => {
    setPayload((prev) => {
      const exists = prev.seriousnessCriteria.includes(crit);
      const next = exists
        ? prev.seriousnessCriteria.filter((x) => x !== crit)
        : [...prev.seriousnessCriteria, crit];
      return { ...prev, seriousnessCriteria: next, isSerious: next.length > 0 ? 'yes' : prev.isSerious };
    });
    setDirty(true);
  };

  const naranjo = useMemo(() => computeNaranjoScore(payload.naranjoAnswers), [payload.naranjoAnswers]);

  const handleSave = async (submitForGrade = false) => {
    if (!activeUnlocked) return;
    setSaving(true);
    try {
      const rec = await saveCaseWork(
        activeCase.id,
        { ...payload, naranjoTotal: naranjo.total },
        submitForGrade
      );
      setGrade(rec.grade);
      setDirty(false);
      if (submitForGrade) setWorkTab('qc');
    } finally {
      setSaving(false);
    }
  };

  const handleReset = () => {
    setPayload(createBlankIcsrPayload(activeCase));
    setGrade(undefined);
    setDirty(true);
  };

  const handleInsertOutline = () => {
    const chronoLines = payload.chronology
      .filter((e) => e.date || e.event)
      .map((e) => `${e.date || '[date]'}: ${e.event || '[clinical event]'}`)
      .join(' ');
    const draft = `This ${activeCase.channel} report concerns a ${payload.patientAge || '[age]'}-year-old ${payload.patientSex || '[sex]'} patient (initials: ${payload.patientInitials || '[initials]'}) from ${payload.adminCountry || activeCase.country} with relevant medical history of ${payload.medicalHistory || '[medical history / none reported]'}. The patient received ${payload.suspectDrugName || '[suspect drug]'} (${payload.suspectActiveIngredient || '[active]'}, ${payload.suspectDose || '[dose]'}, ${payload.suspectRoute}) starting on ${payload.drugStartDate || '[start date]'} for ${payload.suspectIndication || '[indication]'}. Concomitant medications included ${payload.concomitantMeds || '[none / concomitant drugs]'}. On ${payload.eventOnsetDate || '[onset date]'}, the patient experienced ${payload.eventVerbatim || payload.meddraPt || '[adverse event]'}. Relevant investigations: ${payload.labTestsSummary || '[key lab values]'}. Action taken: ${payload.actionTaken || '[action taken]'}. ${chronoLines ? `Chronology notes: ${chronoLines}. ` : ''}Outcome: ${payload.eventOutcome || '[outcome]'}. Seriousness was assessed as ${payload.isSerious === 'yes' ? `Serious (${payload.seriousnessCriteria.join(', ')})` : 'Non-Serious'} and expectedness as ${payload.expectedness || '[expectedness]'}.`;
    update('narrative', draft);
  };

  const xmlOutput = useMemo(() => generateE2bR3TrainingXml(activeCase, payload), [activeCase, payload]);

  const activeTabIdx = WORK_TABS.findIndex((t) => t.id === workTab);
  const stepProgressPct = Math.round(((activeTabIdx + 1) / WORK_TABS.length) * 100);

  const inputCls =
    'w-full px-3 py-2 text-xs border border-[#2A303B] rounded-lg bg-[#0F1114] text-[#F3F6FA] placeholder-[#7A8597] focus:outline-none focus:border-[#38BDF8] transition-colors';
  const labelCls = 'block text-[11px] font-semibold text-[#CBD5E1] mb-1';

  return (
    <div className="max-w-[1440px] mx-auto space-y-4">
      {/* Top Case Selector Bar */}
      <div className="no-print bg-[#16191F] border border-[#2A303B] rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 min-w-0 flex-1">
          {onOpenLibrary && (
            <button
              type="button"
              onClick={onOpenLibrary}
              className="btn-tactile inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#F3F6FA] bg-[#0F1114] border border-[#2A303B] rounded-lg hover:border-[#38BDF8]/50 cursor-pointer whitespace-nowrap shrink-0 self-start sm:self-auto"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-[#38BDF8]" />
              Back to 12-Week List
            </button>
          )}
          <label className="text-xs font-semibold text-[#A3ADBC] whitespace-nowrap shrink-0">
            Active Case:
          </label>
          <select
            value={activeCase.id}
            onChange={(e) => onSelectCase(e.target.value)}
            className="w-full sm:max-w-lg px-3 py-2 text-xs font-medium border border-[#2A303B] rounded-lg bg-[#0F1114] text-[#F3F6FA] focus:outline-none focus:border-[#38BDF8]"
          >
            {Array.from({ length: 12 }, (_, idx) => idx + 1).map((wk) => {
              const wkUnlocked = isWeekUnlocked(wk);
              const wkCases = SYNTHETIC_CASES.filter((c) => c.weekNumber === wk);
              if (wkCases.length === 0) return null;
              return (
                <optgroup key={wk} label={`Week ${wk} (${wkUnlocked ? 'Unlocked' : 'Locked'})`}>
                  {wkCases.map((c) => {
                    const cw = caseWorks[c.id];
                    const suffix = cw?.status === 'graded' ? ` — Graded ${cw.accuracyScore}%` : cw ? ' — Draft' : '';
                    return (
                      <option key={c.id} value={c.id} disabled={!wkUnlocked}>
                        {wkUnlocked ? '' : '[Locked] '}{c.id} · {c.difficulty} · {c.title}{suffix}
                      </option>
                    );
                  })}
                </optgroup>
              );
            })}
          </select>
          <span className="text-xs text-[#7A8597] whitespace-nowrap hidden xl:inline">
            Wk {activeCase.weekNumber} · {activeCase.channel} · {activeCase.country}
            {dirty ? ' · Unsaved changes' : ''}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          <button
            type="button"
            onClick={handleReset}
            disabled={!activeUnlocked}
            className="btn-tactile inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#CBD5E1] bg-[#0F1114] border border-[#2A303B] rounded-lg hover:border-white/25 cursor-pointer whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset
          </button>
          <button
            type="button"
            onClick={() => handleSave(false)}
            disabled={saving || !activeUnlocked}
            className="btn-tactile inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#F3F6FA] bg-[#1E232B] border border-[#2A303B] rounded-lg hover:border-[#38BDF8]/50 cursor-pointer whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Save className="w-3.5 h-3.5" />
            {saving ? 'Saving...' : 'Save Draft'}
          </button>
          <button
            type="button"
            onClick={() => handleSave(true)}
            disabled={saving || !activeUnlocked}
            className="btn-tactile inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#08111A] bg-[#38BDF8] rounded-lg hover:bg-[#7DD3FC] cursor-pointer whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            Submit &amp; Grade
          </button>
          {nextCaseId !== activeCase.id && (
            <button
              type="button"
              onClick={() => onSelectCase(nextCaseId)}
              title={`Open next unlocked case (${nextCaseId})`}
              className="btn-tactile inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#34D399] bg-[#10B981]/12 border border-[#34D399]/35 rounded-lg hover:bg-[#10B981]/20 cursor-pointer whitespace-nowrap"
            >
              Next Case
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Strict Locked Week Gate */}
      {!activeUnlocked ? (
        <div className="no-print bg-[#16191F] border border-[#FBBF24]/35 rounded-xl p-10 text-center max-w-2xl mx-auto space-y-5 my-8">
          <div className="w-12 h-12 rounded-xl bg-[#F59E0B]/12 border border-[#FBBF24]/35 text-[#FBBF24] flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6" />
          </div>
          <div>
            <p className="font-mono text-xs text-[#FBBF24] mb-1">
              Week {activeCase.weekNumber} Locked · {activeCase.id}
            </p>
            <h2 className="text-2xl font-semibold text-[#F3F6FA]">
              Complete Week {unlockedWeek} to Unlock This Case
            </h2>
            <p className="text-sm text-[#A3ADBC] mt-2 leading-relaxed">
              Every week unlocks strictly in order. Pass at least <strong className="text-[#F3F6FA]">{activeWeekInfo?.required ?? 2} cases (≥{minPassAccuracy}% accuracy)</strong> in Week {unlockedWeek} — you currently have <strong className="text-[#38BDF8] font-mono tabular-nums">{activeWeekInfo?.passed ?? 0}/{activeWeekInfo?.required ?? 2}</strong> passed.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => onSelectCase(nextCaseId)}
              className="btn-tactile inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-[#08111A] bg-[#38BDF8] rounded-lg hover:bg-[#7DD3FC] cursor-pointer whitespace-nowrap"
            >
              Continue Active Case ({nextCaseId})
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => (onOpenLibrary ? onOpenLibrary() : onSelectCase(nextCaseId))}
              className="btn-tactile inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-[#F3F6FA] bg-[#0F1114] border border-[#2A303B] rounded-lg hover:border-[#38BDF8]/50 cursor-pointer whitespace-nowrap"
            >
              <FolderOpen className="w-4 h-4" />
              Back to 12-Week List
            </button>
          </div>
        </div>
      ) : (
      /* Main Split Sandbox */
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* LEFT PANE: Pinned Source Document, SmPC & Clock */}
        <section className="no-print xl:col-span-5 bg-[#16191F] border border-[#2A303B] rounded-xl overflow-hidden xl:sticky xl:top-20">
          <div className="px-4 py-3 border-b border-white/[0.08] bg-[#12151A]">
            <div className="flex items-start justify-between gap-2 mb-2.5">
              <div className="min-w-0">
                <p className="font-mono text-[11px] text-[#38BDF8] tabular-nums">
                  {activeCase.id} · Receipt {activeCase.receiptDate}
                  {activeCase.isFinalExam ? ' · FINAL EXAM' : ''}
                </p>
                <h2 className="text-sm font-semibold text-[#F3F6FA] leading-snug mt-0.5">
                  {activeCase.title}
                </h2>
              </div>
            </div>
            <div className="flex items-center gap-1 p-1 bg-[#0F1114] border border-[#2A303B] rounded-lg">
              {(
                [
                  { id: 'source', label: 'Source Report' },
                  { id: 'smpc', label: 'SmPC / IB Excerpt' },
                  { id: 'clock', label: 'Timeline Clock' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSourceTab(t.id)}
                  className={`btn-tactile flex-1 px-2.5 py-1.5 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
                    sourceTab === t.id
                      ? 'bg-[#38BDF8] text-[#08111A] font-semibold'
                      : 'text-[#A3ADBC] hover:text-[#F3F6FA]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div key={sourceTab} className="view-enter p-4 max-h-[68vh] overflow-y-auto">
            {sourceTab === 'source' && (
              <div className="space-y-3">
                <div className="text-[11px] text-[#CBD5E1] bg-[#0F1114] border border-[#2A303B] rounded-lg p-3 space-y-1 font-mono">
                  <p><span className="text-[#7A8597]">From:</span> {activeCase.sourceHeader.from}</p>
                  <p><span className="text-[#7A8597]">Ref:</span> {activeCase.sourceHeader.reference}</p>
                  <p><span className="text-[#7A8597]">Received:</span> {activeCase.sourceHeader.receivedAt}</p>
                </div>
                <pre className="whitespace-pre-wrap font-sans text-xs leading-relaxed text-[#E2E8F0] bg-[#0F1114] border border-[#2A303B] rounded-lg p-4">
                  {activeCase.sourceText}
                </pre>
              </div>
            )}

            {sourceTab === 'smpc' && (
              <div className="space-y-4 text-xs">
                <div className="pb-3 border-b border-white/[0.08]">
                  <p className="font-semibold text-[#F3F6FA] text-sm">{activeCase.smpcExcerpt.productName}</p>
                  <p className="text-[#A3ADBC] mt-0.5">Active: {activeCase.smpcExcerpt.activeIngredient}</p>
                </div>
                <div>
                  <p className="font-semibold text-[#CBD5E1] mb-2">Listed / Expected Reactions (Reference Safety Info)</p>
                  <ul className="list-disc pl-5 space-y-1.5 text-[#CBD5E1] leading-relaxed">
                    {activeCase.smpcExcerpt.listedEvents.map((ev) => (
                      <li key={ev}>{ev}</li>
                    ))}
                  </ul>
                </div>
                <div className="bg-[#F59E0B]/10 border border-[#FBBF24]/30 rounded-lg p-3 text-[#FDE68A] leading-relaxed">
                  <p className="font-semibold mb-1 text-[#FBBF24]">Key Reference Warning</p>
                  <p>{activeCase.smpcExcerpt.warnings}</p>
                </div>
              </div>
            )}

            {sourceTab === 'clock' && (
              <div className="space-y-3 text-xs">
                <p className="text-[#A3ADBC] leading-relaxed">
                  Calculated dynamically from your entered <strong className="text-[#F3F6FA]">Day Zero</strong>:{' '}
                  <span className="font-mono font-semibold text-[#38BDF8] tabular-nums">
                    {payload.dayZero || 'Not locked yet'}
                  </span>
                </p>
                <div className="divide-y divide-white/[0.06] border border-[#2A303B] bg-[#0F1114] rounded-lg">
                  {[
                    { rule: 'India CDSCO/NDCT Initial Trial SAE', days: 1, note: 'Within 24 hours of knowledge' },
                    { rule: 'Global Fatal / Life-Threatening SUSAR', days: 7, note: '+8 days detailed follow-up' },
                    { rule: 'India CDSCO Detailed Trial SAE Analysis', days: 14, note: 'Follow-up after initial 24h' },
                    { rule: 'Expedited Serious / Post-Marketing ICSR', days: 15, note: 'FDA / EMA / MHRA / PvPI' },
                    { rule: 'Non-Serious Standard Submission', days: 90, note: 'Periodic / routine window' },
                  ].map((item) => (
                    <div key={item.rule} className="p-3 flex items-center justify-between gap-2">
                      <div>
                        <p className="font-medium text-[#F3F6FA]">{item.rule}</p>
                        <p className="text-[11px] text-[#7A8597]">{item.note}</p>
                      </div>
                      <span className="font-mono text-xs font-semibold text-[#38BDF8] tabular-nums whitespace-nowrap">
                        {addDays(payload.dayZero, item.days)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>

        {/* RIGHT PANE: 8-Step Structured Workbench */}
        <section className="xl:col-span-7 bg-[#16191F] border border-[#2A303B] rounded-xl overflow-hidden print-full">
          {/* Workflow Stepper Tabs + Thin Progress Rail */}
          <div className="no-print border-b border-white/[0.08] bg-[#12151A]">
            <div className="overflow-x-auto">
              <div className="flex items-center px-2.5 py-2 gap-1 min-w-max">
                {WORK_TABS.map((tab) => {
                  const active = workTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setWorkTab(tab.id)}
                      className={`btn-tactile px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-[#38BDF8] text-[#08111A] font-semibold'
                          : 'text-[#A3ADBC] hover:bg-white/[0.05] hover:text-[#F3F6FA]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="h-[2px] w-full bg-[#0F1114]">
              <div
                className="h-full bg-gradient-to-r from-[#0284C7] to-[#38BDF8] transition-all duration-200"
                style={{ width: `${stepProgressPct}%` }}
              />
            </div>
          </div>

          <div key={workTab} className="view-enter p-5 lg:p-6 space-y-5">
            {/* Step 1: Validity & Day Zero */}
            {workTab === 'validity' && (
              <div className="space-y-5">
                <div>
                  <h3 className="text-base font-semibold text-[#F3F6FA]">Case Validity &amp; Day Zero</h3>
                  <p className="text-xs text-[#A3ADBC] mt-1">
                    Confirm the 4 minimum criteria required for a valid ICSR before starting the regulatory clock.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {(
                    [
                      { key: 'hasPatient', label: 'Identifiable Patient (initials, age, sex, or ID)' },
                      { key: 'hasReporter', label: 'Identifiable Reporter (name, contact, or role)' },
                      { key: 'hasProduct', label: 'Suspect Medicinal Product (specific product)' },
                      { key: 'hasEvent', label: 'Adverse Event / Reaction (or special situation)' },
                    ] as const
                  ).map((crit) => (
                    <label
                      key={crit.key}
                      className={`flex items-start gap-2.5 p-3 rounded-lg border cursor-pointer transition-colors ${
                        payload[crit.key]
                          ? 'bg-[#38BDF8]/10 border-[#38BDF8]/40 text-[#F3F6FA]'
                          : 'bg-[#0F1114] border-[#2A303B] text-[#CBD5E1] hover:border-white/25'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={payload[crit.key]}
                        onChange={(e) => update(crit.key, e.target.checked)}
                        className="mt-0.5 accent-[#38BDF8]"
                      />
                      <span className="text-xs leading-snug">{crit.label}</span>
                    </label>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                  <div>
                    <label className={labelCls}>Is this a valid ICSR?</label>
                    <select
                      value={payload.isValidIcsr}
                      onChange={(e) => update('isValidIcsr', e.target.value as 'yes' | 'no' | '')}
                      className={inputCls}
                    >
                      <option value="">Select determination...</option>
                      <option value="yes">Yes — Valid ICSR (all 4 criteria met)</option>
                      <option value="no">No — Invalid / Incomplete Inquiry</option>
                    </select>
                  </div>
                  <div>
                    <label className={labelCls}>Day Zero Date (leave blank if invalid)</label>
                    <input
                      type="date"
                      value={payload.dayZero}
                      onChange={(e) => update('dayZero', e.target.value)}
                      className={`${inputCls} font-mono tabular-nums`}
                    />
                  </div>
                </div>

                <div>
                  <label className={labelCls}>Validity Rationale &amp; Intake Note</label>
                  <textarea
                    rows={3}
                    value={payload.validityNote}
                    onChange={(e) => update('validityNote', e.target.value)}
                    placeholder="Document why the report is valid or which minimum criteria are missing..."
                    className={inputCls}
                  />
                </div>
              </div>
            )}

            {/* Step 2: Duplicate Check */}
            {workTab === 'duplicate' && (
              <div className="space-y-5">
                <div>
                  <h3 className="text-base font-semibold text-[#F3F6FA]">Duplicate Search &amp; Review</h3>
                  <p className="text-xs text-[#A3ADBC] mt-1">
                    Compare incoming source details against existing safety database candidates to prevent duplicate submissions.
                  </p>
                </div>

                {activeCase.duplicateCandidates.length === 0 ? (
                  <div className="p-4 border border-[#2A303B] rounded-lg bg-[#0F1114] text-xs text-[#A3ADBC]">
                    No matching candidate records returned by the simulated safety database search index for this patient/product combination. Mark reviewed and select <strong className="text-[#F3F6FA]">No (Unique case)</strong> below.
                  </div>
                ) : (
                  <div className="overflow-x-auto border border-[#2A303B] bg-[#0F1114] rounded-lg">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[#12151A] text-[#7A8597] border-b border-white/[0.08]">
                        <tr>
                          <th className="py-2.5 px-3 font-semibold">Case ID</th>
                          <th className="py-2.5 px-3 font-semibold">Patient</th>
                          <th className="py-2.5 px-3 font-semibold">Drug &amp; Event</th>
                          <th className="py-2.5 px-3 font-semibold">Onset / Country</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/[0.06]">
                        {activeCase.duplicateCandidates.map((cand) => (
                          <tr key={cand.existingCaseId} className="hover:bg-[#1E232B]/70">
                            <td className="py-2.5 px-3 font-mono text-[#38BDF8] whitespace-nowrap">{cand.existingCaseId}</td>
                            <td className="py-2.5 px-3 text-[#CBD5E1]">{cand.patientInitials} · {cand.ageSex}</td>
                            <td className="py-2.5 px-3">
                              <span className="font-medium text-[#F3F6FA]">{cand.suspectDrug}</span> <span className="text-[#A3ADBC]">— {cand.eventTerm}</span>
                              <p className="text-[11px] text-[#7A8597] mt-0.5">{cand.reporterName}</p>
                            </td>
                            <td className="py-2.5 px-3 font-mono tabular-nums whitespace-nowrap text-[#CBD5E1]">{cand.onsetDate} · {cand.country}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                <label className="flex items-center gap-2 text-xs font-medium text-[#CBD5E1] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={payload.duplicateReviewed}
                    onChange={(e) => update('duplicateReviewed', e.target.checked)}
                    className="accent-[#38BDF8]"
                  />
                  I have completed the database duplicate search comparison
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className={labelCls}>Duplicate Determination</label>
                    <select
                      value={payload.isDuplicate}
                      onChange={(e) => update('isDuplicate', e.target.value as 'yes' | 'no' | '')}
                      className={inputCls}
                    >
                      <option value="">Select...</option>
                      <option value="no">No — Unique new case</option>
                      <option value="yes">Yes — Potential duplicate (merge as follow-up)</option>
                    </select>
                  </div>
                  <div>
                    <label className={labelCls}>Matching Existing Case ID (if duplicate)</label>
                    <input
                      type="text"
                      value={payload.duplicateOfId}
                      onChange={(e) => update('duplicateOfId', e.target.value)}
                      placeholder="e.g., AZN-DB-2026-00594"
                      className={`${inputCls} font-mono`}
                    />
                  </div>
                </div>

                <div>
                  <label className={labelCls}>Duplicate Rationale</label>
                  <textarea
                    rows={3}
                    value={payload.duplicateRationale}
                    onChange={(e) => update('duplicateRationale', e.target.value)}
                    placeholder="Explain which fields matched or differed (patient, drug, event, onset date, reporter)..."
                    className={inputCls}
                  />
                </div>
              </div>
            )}

            {/* Step 3: E2B(R3) Structured Data Entry */}
            {workTab === 'entry' && (
              <div className="space-y-5">
                <div>
                  <h3 className="text-base font-semibold text-[#F3F6FA]">ICH E2B(R3)-Aligned Structured Data Entry</h3>
                  <p className="text-xs text-[#A3ADBC] mt-1">
                    Extract patient, reporter, suspect drug, reaction, and lab facts directly from the left source document.
                  </p>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label className={labelCls}>Patient Initials</label>
                    <input value={payload.patientInitials} onChange={(e) => update('patientInitials', e.target.value)} placeholder="e.g., V.S." className={inputCls} />
                  </div>
                  <div>
                    <label className={labelCls}>Age (Years)</label>
                    <input value={payload.patientAge} onChange={(e) => update('patientAge', e.target.value)} placeholder="e.g., 52" className={`${inputCls} font-mono tabular-nums`} />
                  </div>
                  <div>
                    <label className={labelCls}>Sex</label>
                    <select value={payload.patientSex} onChange={(e) => update('patientSex', e.target.value as IcsrPayload['patientSex'])} className={inputCls}>
                      <option value="">Select...</option>
                      <option value="Male">Male</option>
                      <option value="Female">Female</option>
                      <option value="Unknown">Unknown</option>
                    </select>
                  </div>
                  <div>
                    <label className={labelCls}>Weight (kg)</label>
                    <input value={payload.patientWeightKg} onChange={(e) => update('patientWeightKg', e.target.value)} placeholder="e.g., 74" className={`${inputCls} font-mono tabular-nums`} />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className={labelCls}>Reporter Name</label>
                    <input value={payload.reporterName} onChange={(e) => update('reporterName', e.target.value)} placeholder="e.g., Dr. R. Kulkarni" className={inputCls} />
                  </div>
                  <div>
                    <label className={labelCls}>Qualification</label>
                    <select value={payload.reporterQualification} onChange={(e) => update('reporterQualification', e.target.value)} className={inputCls}>
                      <option value="Physician">Physician</option>
                      <option value="Pharmacist">Pharmacist</option>
                      <option value="Other HCP">Other Health Professional</option>
                      <option value="Consumer">Consumer / Patient</option>
                    </select>
                  </div>
                  <div>
                    <label className={labelCls}>Primary Country</label>
                    <input value={payload.adminCountry} onChange={(e) => update('adminCountry', e.target.value)} className={inputCls} />
                  </div>
                </div>

                <div>
                  <label className={labelCls}>Relevant Medical History</label>
                  <input value={payload.medicalHistory} onChange={(e) => update('medicalHistory', e.target.value)} placeholder="e.g., Essential hypertension; no prior liver disease" className={inputCls} />
                </div>

                <div className="pt-3 border-t border-white/[0.08] grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className={labelCls}>Suspect Product (Reported Name)</label>
                    <input value={payload.suspectDrugName} onChange={(e) => update('suspectDrugName', e.target.value)} placeholder="e.g., Augmentin 625 Duo" className={inputCls} />
                  </div>
                  <div>
                    <label className={labelCls}>Active Ingredient</label>
                    <input value={payload.suspectActiveIngredient} onChange={(e) => update('suspectActiveIngredient', e.target.value)} placeholder="e.g., Amoxicillin / Clavulanic acid" className={inputCls} />
                  </div>
                  <div>
                    <label className={labelCls}>Dose &amp; Frequency</label>
                    <input value={payload.suspectDose} onChange={(e) => update('suspectDose', e.target.value)} placeholder="e.g., 625 mg BID" className={inputCls} />
                  </div>
                  <div>
                    <label className={labelCls}>Indication</label>
                    <input value={payload.suspectIndication} onChange={(e) => update('suspectIndication', e.target.value)} placeholder="e.g., Acute bacterial sinusitis" className={inputCls} />
                  </div>
                  <div>
                    <label className={labelCls}>Drug Start Date</label>
                    <input type="date" value={payload.drugStartDate} onChange={(e) => update('drugStartDate', e.target.value)} className={`${inputCls} font-mono tabular-nums`} />
                  </div>
                  <div>
                    <label className={labelCls}>Drug Stop Date</label>
                    <input type="date" value={payload.drugStopDate} onChange={(e) => update('drugStopDate', e.target.value)} className={`${inputCls} font-mono tabular-nums`} />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className={labelCls}>Action Taken with Drug</label>
                    <select value={payload.actionTaken} onChange={(e) => update('actionTaken', e.target.value)} className={inputCls}>
                      <option value="">Select...</option>
                      <option value="Drug withdrawn">Drug withdrawn</option>
                      <option value="Dose reduced">Dose reduced</option>
                      <option value="Dose not changed">Dose not changed</option>
                      <option value="Course already completed">Course already completed</option>
                      <option value="Unknown">Unknown</option>
                    </select>
                  </div>
                  <div>
                    <label className={labelCls}>Concomitant Medications</label>
                    <input value={payload.concomitantMeds} onChange={(e) => update('concomitantMeds', e.target.value)} placeholder="e.g., Telmisartan 40 mg OD" className={inputCls} />
                  </div>
                </div>

                <div className="pt-3 border-t border-white/[0.08] grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="sm:col-span-2">
                    <label className={labelCls}>Event Verbatim Term</label>
                    <input value={payload.eventVerbatim} onChange={(e) => update('eventVerbatim', e.target.value)} placeholder="Exact wording from source document..." className={inputCls} />
                  </div>
                  <div>
                    <label className={labelCls}>Event Onset Date</label>
                    <input type="date" value={payload.eventOnsetDate} onChange={(e) => update('eventOnsetDate', e.target.value)} className={`${inputCls} font-mono tabular-nums`} />
                  </div>
                  <div>
                    <label className={labelCls}>Outcome</label>
                    <select value={payload.eventOutcome} onChange={(e) => update('eventOutcome', e.target.value)} className={inputCls}>
                      <option value="">Select...</option>
                      <option value="Recovered / Resolved">Recovered / Resolved</option>
                      <option value="Recovering / Resolving">Recovering / Resolving</option>
                      <option value="Not Recovered / Not Resolved">Not Recovered / Not Resolved</option>
                      <option value="Recovered with Sequelae">Recovered with Sequelae</option>
                      <option value="Fatal">Fatal</option>
                      <option value="Unknown">Unknown</option>
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className={labelCls}>Key Lab / Diagnostic Results</label>
                    <textarea rows={2} value={payload.labTestsSummary} onChange={(e) => update('labTestsSummary', e.target.value)} placeholder="Include exact values, units, and dates..." className={inputCls} />
                  </div>
                </div>
              </div>
            )}

            {/* Step 4: Interactive MedDRA & WHODrug Terminology Lookup & Validation */}
            {workTab === 'coding' && (
              <TerminologyLookupWidget
                payload={payload}
                onApplyMeddra={(m) => {
                  setPayload((prev) => ({
                    ...prev,
                    meddraLlt: m.llt,
                    meddraPt: m.pt,
                    meddraPtCode: m.code,
                    meddraSoc: m.soc,
                  }));
                  setDirty(true);
                }}
                onClearMeddra={() => {
                  setPayload((prev) => ({
                    ...prev,
                    meddraLlt: '',
                    meddraPt: '',
                    meddraPtCode: '',
                    meddraSoc: '',
                  }));
                  setDirty(true);
                }}
                onUpdateMeddraField={(field, value) => {
                  update(field, value);
                }}
                onApplyWhoDrug={(d) => {
                  setPayload((prev) => ({
                    ...prev,
                    suspectDrugName: prev.suspectDrugName || d.tradeName,
                    suspectActiveIngredient: d.activeIngredient,
                    suspectAtcCode: d.atcCode,
                    suspectRoute: d.route,
                    whoDrugCode: d.drugCode,
                  }));
                  setDirty(true);
                }}
                onClearWhoDrug={() => {
                  setPayload((prev) => ({
                    ...prev,
                    suspectActiveIngredient: '',
                    suspectAtcCode: '',
                    whoDrugCode: '',
                  }));
                  setDirty(true);
                }}
              />
            )}

            {/* Step 5: Assessment & Causality */}
            {workTab === 'assessment' && (
              <div className="space-y-5">
                <div>
                  <h3 className="text-base font-semibold text-[#F3F6FA]">Seriousness, Expectedness &amp; Causality</h3>
                  <p className="text-xs text-[#A3ADBC] mt-1">
                    Keep <strong className="text-[#F3F6FA]">Seriousness</strong> (ICH E2A regulatory criteria) separate from <strong className="text-[#F3F6FA]">Severity</strong> (clinical intensity).
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className={labelCls}>Seriousness</label>
                    <select value={payload.isSerious} onChange={(e) => update('isSerious', e.target.value as 'yes' | 'no' | '')} className={inputCls}>
                      <option value="">Select...</option>
                      <option value="yes">Serious</option>
                      <option value="no">Non-Serious</option>
                    </select>
                  </div>
                  <div>
                    <label className={labelCls}>Severity (Intensity)</label>
                    <select value={payload.severity} onChange={(e) => update('severity', e.target.value as IcsrPayload['severity'])} className={inputCls}>
                      <option value="">Select...</option>
                      <option value="Mild">Mild</option>
                      <option value="Moderate">Moderate</option>
                      <option value="Severe">Severe</option>
                      <option value="Unknown">Unknown</option>
                    </select>
                  </div>
                  <div>
                    <label className={labelCls}>Expectedness (vs SmPC/IB)</label>
                    <select value={payload.expectedness} onChange={(e) => update('expectedness', e.target.value as ExpectednessStatus | '')} className={inputCls}>
                      <option value="">Select...</option>
                      <option value="Expected / Listed">Expected / Listed</option>
                      <option value="Unexpected / Unlisted">Unexpected / Unlisted</option>
                      <option value="Unassessable">Unassessable</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className={labelCls}>ICH E2A Seriousness Criteria (check all that apply)</label>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {SERIOUSNESS_OPTIONS.map((crit) => {
                      const checked = payload.seriousnessCriteria.includes(crit);
                      return (
                        <label
                          key={crit}
                          className={`flex items-center gap-2 p-2.5 border rounded-lg text-xs cursor-pointer transition-colors ${
                            checked
                              ? 'bg-[#F43F5E]/12 border-[#FB7185]/45 text-[#F3F6FA]'
                              : 'bg-[#0F1114] border-[#2A303B] text-[#CBD5E1] hover:border-white/25'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleSeriousness(crit)}
                            className="accent-[#FB7185]"
                          />
                          <span>{crit}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className={labelCls}>Reporting Timeline</label>
                    <select value={payload.reportingTimelineDays} onChange={(e) => update('reportingTimelineDays', e.target.value)} className={inputCls}>
                      <option value="">Select clock...</option>
                      <option value="1">24 Hours (India Trial SAE)</option>
                      <option value="7">7-Day (Fatal/LT SUSAR)</option>
                      <option value="15">15-Day (Expedited Serious)</option>
                      <option value="90">90-Day (Non-Serious)</option>
                    </select>
                  </div>
                  <div>
                    <label className={labelCls}>Dechallenge</label>
                    <select value={payload.dechallenge} onChange={(e) => update('dechallenge', e.target.value as IcsrPayload['dechallenge'])} className={inputCls}>
                      <option value="">Select...</option>
                      <option value="Positive">Positive (improved)</option>
                      <option value="Negative">Negative (no change)</option>
                      <option value="Not applicable">Not applicable</option>
                      <option value="Unknown">Unknown</option>
                    </select>
                  </div>
                  <div>
                    <label className={labelCls}>WHO-UMC Category</label>
                    <select value={payload.whoUmc} onChange={(e) => update('whoUmc', e.target.value as WhoUmcCategory | '')} className={inputCls}>
                      <option value="">Select...</option>
                      {WHO_UMC_OPTIONS.map((w) => (
                        <option key={w} value={w}>{w}</option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Live 10-question Naranjo Algorithm */}
                <div className="pt-4 border-t border-white/[0.08]">
                  <div className="flex items-center justify-between gap-4 mb-3">
                    <div>
                      <h4 className="text-sm font-semibold text-[#F3F6FA]">Naranjo Algorithm Calculator</h4>
                      <p className="text-[11px] text-[#7A8597]">Scoring: ≥9 Definite · 5–8 Probable · 1–4 Possible · ≤0 Doubtful</p>
                    </div>
                    <div className="text-right font-mono tabular-nums">
                      <p className="text-lg font-semibold text-[#38BDF8]">{naranjo.total}</p>
                      <p className="text-[11px] font-sans font-medium text-[#A3ADBC]">{naranjo.category}</p>
                    </div>
                  </div>
                  <div className="divide-y divide-white/[0.06] border border-[#2A303B] bg-[#0F1114] rounded-lg">
                    {NARANJO_QUESTIONS.map((q, idx) => (
                      <div key={q.id} className="p-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                        <span className="text-[#CBD5E1]">
                          <span className="font-mono text-[#7A8597] mr-1.5">{idx + 1}.</span>
                          {q.text}
                        </span>
                        <div className="flex items-center gap-1 shrink-0">
                          {(['yes', 'no', 'dk'] as const).map((choice) => {
                            const active = payload.naranjoAnswers[q.id] === choice;
                            return (
                              <button
                                key={choice}
                                type="button"
                                onClick={() => {
                                  update('naranjoAnswers', { ...payload.naranjoAnswers, [q.id]: choice });
                                }}
                                className={`btn-tactile px-2.5 py-1 text-[11px] font-medium rounded border cursor-pointer ${
                                  active
                                    ? 'bg-[#38BDF8] text-[#08111A] border-[#38BDF8] font-semibold'
                                    : 'bg-[#16191F] text-[#A3ADBC] border-[#2A303B] hover:border-white/25'
                                }`}
                              >
                                {choice === 'yes' ? 'Yes' : choice === 'no' ? 'No' : 'DK'}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Step 6: Chronology & Narrative */}
            {workTab === 'narrative' && (
              <div className="space-y-5">
                <div>
                  <h3 className="text-base font-semibold text-[#F3F6FA]">Clinical Chronology &amp; Safety Narrative</h3>
                  <p className="text-xs text-[#A3ADBC] mt-1">
                    Build a factual timeline first, then write a concise chronological medical summary covering patient, product, event, labs, action taken, and outcome.
                  </p>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className={labelCls}>Chronology Timeline</label>
                    <button
                      type="button"
                      onClick={() =>
                        update('chronology', [
                          ...payload.chronology,
                          { id: `chr-${Date.now()}`, date: '', event: '' },
                        ])
                      }
                      className="btn-tactile inline-flex items-center gap-1 text-xs font-semibold text-[#38BDF8] hover:text-[#7DD3FC] cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add Row
                    </button>
                  </div>
                  {payload.chronology.map((row, idx) => (
                    <div key={row.id} className="flex items-center gap-2">
                      <input
                        type="date"
                        value={row.date}
                        onChange={(e) => {
                          const next = [...payload.chronology];
                          next[idx] = { ...row, date: e.target.value };
                          update('chronology', next);
                        }}
                        className="w-36 px-2.5 py-2 text-xs font-mono border border-[#2A303B] rounded-lg bg-[#0F1114] text-[#F3F6FA]"
                      />
                      <input
                        type="text"
                        value={row.event}
                        onChange={(e) => {
                          const next = [...payload.chronology];
                          next[idx] = { ...row, event: e.target.value };
                          update('chronology', next);
                        }}
                        placeholder="Describe clinical event, dose, or lab finding..."
                        className={inputCls}
                      />
                      {payload.chronology.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            update(
                              'chronology',
                              payload.chronology.filter((r) => r.id !== row.id)
                            )
                          }
                          className="p-2 text-[#7A8597] hover:text-[#FB7185] cursor-pointer"
                          aria-label="Remove chronology row"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-[11px] font-semibold text-[#CBD5E1]">Case Safety Narrative</label>
                    <button
                      type="button"
                      onClick={handleInsertOutline}
                      className="btn-tactile text-xs font-semibold text-[#38BDF8] hover:text-[#7DD3FC] cursor-pointer"
                    >
                      Draft outline from entered fields
                    </button>
                  </div>
                  <textarea
                    rows={10}
                    value={payload.narrative}
                    onChange={(e) => update('narrative', e.target.value)}
                    placeholder="Write a clear, factual, chronological safety narrative including patient demographics, suspect & concomitant drugs, event onset, key lab values & units, action taken, dechallenge/rechallenge, and final outcome..."
                    className={`${inputCls} leading-relaxed`}
                  />
                  <div className="flex items-center justify-between text-[11px] text-[#7A8597] mt-1.5 font-mono tabular-nums">
                    <span>{payload.narrative.trim().length} characters</span>
                    <span>Target ≥ 120 chars with objective clinical facts</span>
                  </div>
                </div>
              </div>
            )}

            {/* Step 7: Follow-Up Queries */}
            {workTab === 'followup' && (
              <div className="space-y-4">
                <div>
                  <h3 className="text-base font-semibold text-[#F3F6FA]">Follow-Up Information &amp; Queries</h3>
                  <p className="text-xs text-[#A3ADBC] mt-1">
                    Identify missing clinical or product details and write polite, targeted questions for the reporter.
                  </p>
                </div>

                <div>
                  <label className={labelCls}>Is follow-up required?</label>
                  <select value={payload.followUpNeeded} onChange={(e) => update('followUpNeeded', e.target.value as 'yes' | 'no' | '')} className={`sm:w-64 ${inputCls}`}>
                    <option value="">Select...</option>
                    <option value="yes">Yes — Missing information identified</option>
                    <option value="no">No — Case complete</option>
                  </select>
                </div>

                <div>
                  <label className={labelCls}>Draft Follow-Up Questions</label>
                  <textarea
                    rows={6}
                    value={payload.followUpQuestions}
                    onChange={(e) => update('followUpQuestions', e.target.value)}
                    placeholder="1. Confirm exact batch/lot number...&#10;2. Request final discharge lab values and recovery date..."
                    className={inputCls}
                  />
                </div>
              </div>
            )}

            {/* Step 8: Self-QC, Automated Grade Report & E2B(R3) XML */}
            {workTab === 'qc' && (
              <div className="space-y-6">
                <div>
                  <h3 className="text-base font-semibold text-[#F3F6FA]">Self-QC Checklist, Grading &amp; E2B(R3) XML</h3>
                  <p className="text-xs text-[#A3ADBC] mt-1">
                    Reconcile source document, structured fields, and narrative before submitting for automated accuracy review.
                  </p>
                </div>

                <div className="space-y-2">
                  {payload.qcChecklist.map((item, idx) => (
                    <div key={item.id} className="p-3 border border-[#2A303B] bg-[#0F1114] rounded-lg space-y-2">
                      <label className="flex items-start gap-2.5 text-xs text-[#CBD5E1] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={item.checked}
                          onChange={(e) => {
                            const next = [...payload.qcChecklist];
                            next[idx] = { ...item, checked: e.target.checked };
                            update('qcChecklist', next);
                          }}
                          className="mt-0.5 accent-[#34D399]"
                        />
                        <span>{item.label}</span>
                      </label>
                      <input
                        type="text"
                        value={item.correctionNote}
                        onChange={(e) => {
                          const next = [...payload.qcChecklist];
                          next[idx] = { ...item, correctionNote: e.target.value };
                          update('qcChecklist', next);
                        }}
                        placeholder="Optional correction note..."
                        className="w-full px-2.5 py-1.5 text-[11px] border border-[#2A303B] rounded bg-[#16191F] text-[#F3F6FA] placeholder-[#7A8597] focus:outline-none focus:border-[#38BDF8]"
                      />
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-white/[0.08]">
                  <button
                    type="button"
                    onClick={() => handleSave(true)}
                    disabled={saving}
                    className="btn-tactile inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#08111A] bg-[#38BDF8] rounded-lg hover:bg-[#7DD3FC] cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Validate &amp; Grade Case
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowXml((s) => !s)}
                    className="btn-tactile inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#CBD5E1] bg-[#0F1114] border border-[#2A303B] rounded-lg hover:border-[#38BDF8]/50 cursor-pointer"
                  >
                    <Code2 className="w-3.5 h-3.5" />
                    {showXml ? 'Hide E2B(R3) XML' : 'Preview E2B(R3) XML'}
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadTextFile(`${activeCase.id}_E2BR3_TRAINING.xml`, xmlOutput, 'application/xml')}
                    className="btn-tactile inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#CBD5E1] bg-[#0F1114] border border-[#2A303B] rounded-lg hover:border-[#38BDF8]/50 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download XML
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="no-print btn-tactile inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#CBD5E1] bg-[#0F1114] border border-[#2A303B] rounded-lg hover:border-[#38BDF8]/50 cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    Print Summary
                  </button>
                </div>

                {showXml && (
                  <pre className="p-4 bg-[#0B0D10] border border-[#2A303B] text-[#BAE6FD] rounded-xl text-[11px] font-mono overflow-x-auto max-h-80 leading-relaxed">
                    {xmlOutput}
                  </pre>
                )}

                {grade && (
                  <div className="pt-4 border-t border-white/[0.08] space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-4 bg-[#0F1114] border border-[#2A303B] rounded-xl p-4">
                      <div>
                        <p className="text-xs font-semibold text-[#A3ADBC]">Field-Level Accuracy Report</p>
                        <p className="font-mono text-2xl font-semibold text-[#F3F6FA] tabular-nums mt-0.5">
                          {grade.accuracyScore}%{' '}
                          <span className="text-xs font-sans font-normal text-[#7A8597]">
                            ({grade.passedCount} / {grade.totalChecks} checks passed · {grade.accuracyScore >= minPassAccuracy ? 'Passed unlock gate' : `Needs ≥${minPassAccuracy}% to count`})
                          </span>
                        </p>
                      </div>
                      <div className="text-right">
                        {grade.criticalErrors.length === 0 ? (
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#34D399]">
                            <CheckCircle2 className="w-4 h-4" />
                            0 Critical Errors
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#FB7185]">
                            <AlertTriangle className="w-4 h-4" />
                            {grade.criticalErrors.length} Critical Error(s)
                          </span>
                        )}
                      </div>
                    </div>

                    {currentCaseWeekInfo?.satisfied && activeCase.weekNumber < 12 && (
                      <div className="bg-[#10B981]/10 border border-[#34D399]/35 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                        <p className="text-[#A7F3D0]">
                          <strong>Week {activeCase.weekNumber} requirement met ({currentCaseWeekInfo.passed}/{currentCaseWeekInfo.required} passed).</strong>{' '}
                          Week {activeCase.weekNumber + 1} is now unlocked! Any remaining case in Week {activeCase.weekNumber} is optional bonus mastery.
                        </p>
                        <button
                          type="button"
                          onClick={() => onSelectCase(nextCaseId)}
                          className="btn-tactile px-3 py-1.5 font-semibold text-[#08111A] bg-[#34D399] rounded-md hover:bg-[#6EE7B7] cursor-pointer whitespace-nowrap shrink-0"
                        >
                          Continue ({nextCaseId}) →
                        </button>
                      </div>
                    )}

                    <div className="overflow-x-auto border border-[#2A303B] bg-[#0F1114] rounded-lg">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-[#12151A] border-b border-white/[0.08] text-[#7A8597]">
                          <tr>
                            <th className="py-2 px-3 font-semibold">Check</th>
                            <th className="py-2 px-3 font-semibold">Status</th>
                            <th className="py-2 px-3 font-semibold">Your Entry</th>
                            <th className="py-2 px-3 font-semibold">Expected</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/[0.06]">
                          {grade.items.map((item) => (
                            <tr key={item.field} className={item.passed ? '' : item.isCritical ? 'bg-[#F43F5E]/10' : 'bg-[#F59E0B]/10'}>
                              <td className="py-2 px-3 font-medium text-[#F3F6FA]">
                                {item.label}
                                <p className="text-[11px] font-normal text-[#7A8597]">{item.note}</p>
                              </td>
                              <td className="py-2 px-3 whitespace-nowrap font-semibold">
                                {item.passed ? (
                                  <span className="text-[#34D399]">Pass</span>
                                ) : item.isCritical ? (
                                  <span className="text-[#FB7185]">Critical</span>
                                ) : (
                                  <span className="text-[#FBBF24]">Review</span>
                                )}
                              </td>
                              <td className="py-2 px-3 text-[#CBD5E1]">{item.actual}</td>
                              <td className="py-2 px-3 text-[#CBD5E1]">{item.expected}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    <div className="p-4 border border-[#2A303B] rounded-lg bg-[#0F1114] text-xs">
                      <p className="font-semibold text-[#F3F6FA] mb-1.5">Recommended Follow-Up Points for Interview Review</p>
                      <ul className="list-disc pl-5 space-y-1 text-[#CBD5E1]">
                        {activeCase.gold.followUpSuggestions.map((s) => (
                          <li key={s}>{s}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Step-by-Step Navigation Bar */}
            <div className="no-print pt-5 mt-6 border-t border-white/[0.08] flex items-center justify-between gap-3">
              <button
                type="button"
                disabled={activeTabIdx === 0}
                onClick={() => {
                  if (activeTabIdx > 0) setWorkTab(WORK_TABS[activeTabIdx - 1].id);
                }}
                className="btn-tactile inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#F3F6FA] bg-[#0F1114] border border-[#2A303B] rounded-lg hover:border-[#38BDF8]/50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Previous Step
              </button>

              {workTab !== 'qc' ? (
                <button
                  type="button"
                  onClick={() => {
                    if (activeTabIdx < WORK_TABS.length - 1) setWorkTab(WORK_TABS[activeTabIdx + 1].id);
                  }}
                  className="btn-tactile inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#08111A] bg-[#38BDF8] rounded-lg hover:bg-[#7DD3FC] cursor-pointer whitespace-nowrap"
                >
                  Next: {WORK_TABS[activeTabIdx + 1]?.label}
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              ) : grade ? (
                <button
                  type="button"
                  onClick={() => onSelectCase(nextCaseId)}
                  className="btn-tactile inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#08111A] bg-[#34D399] rounded-lg hover:bg-[#6EE7B7] cursor-pointer whitespace-nowrap"
                >
                  Open Next Unlocked Case ({nextCaseId})
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => handleSave(true)}
                  disabled={saving}
                  className="btn-tactile inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#08111A] bg-[#38BDF8] rounded-lg hover:bg-[#7DD3FC] cursor-pointer whitespace-nowrap disabled:opacity-60"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Submit &amp; Grade Case
                </button>
              )}
            </div>
          </div>
        </section>
      </div>
      )}

      {/* 12-Week Task Deliverables Reference Strip */}
      <details className="no-print bg-[#16191F] border border-[#2A303B] rounded-xl p-4">
        <summary className="text-xs font-semibold text-[#F3F6FA] cursor-pointer flex items-center justify-between gap-3">
          <span>12-Week Task Deliverables Checklist ({PROJECT_DELIVERABLES.project1.length} brochure requirements)</span>
          <span className="text-[11px] font-normal text-[#7A8597]">Click to expand</span>
        </summary>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 mt-4 pt-3 border-t border-white/[0.08]">
          {PROJECT_DELIVERABLES.project1.map((item, i) => (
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
