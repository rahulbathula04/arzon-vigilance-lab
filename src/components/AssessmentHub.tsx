import { useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Lock,
  Printer,
  Save,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useWorkspace } from '../contexts/WorkspaceContext';
import {
  ASSESSMENT_WEIGHTS,
  COMPLETION_CRITERIA,
  TRANSPARENCY_DISCLAIMER,
  VIVA_PREP_CHECKLIST,
} from '../data/curriculum';
import { SIGNAL_SCENARIOS } from '../data/literatureAndQuiz';
import { calculateDisproportionality } from '../lib/pvEngine';
import { ArzonBrandLockup } from './ArzonBrand';
import { TimedQuizExam } from './TimedQuizExam';

type HubTab = 'quiz' | 'signal' | 'exam' | 'transcript';

export function AssessmentHub({ onOpenCase }: { onOpenCase: (caseId: string) => void }) {
  const { profile } = useAuth();
  const {
    assessment,
    saveAssessment,
    computeWeightedProgress,
    trainerReview,
    isWeekUnlocked,
    unlockedWeek,
    weekProgress,
    minPassAccuracy,
  } = useWorkspace();
  const week12Unlocked = isWeekUnlocked(12);
  const activeWeekInfo = weekProgress[unlockedWeek];
  const [tab, setTab] = useState<HubTab>('quiz');
  const [vivaChecks, setVivaChecks] = useState<Record<string, boolean>>(assessment.vivaSelfChecks || {});
  const [saving, setSaving] = useState(false);

  // Interactive Signal Detection 2x2 table
  const [selectedSigIdx, setSelectedSigIdx] = useState(0);
  const [cellA, setCellA] = useState(SIGNAL_SCENARIOS[0].a);
  const [cellB, setCellB] = useState(SIGNAL_SCENARIOS[0].b);
  const [cellC, setCellC] = useState(SIGNAL_SCENARIOS[0].c);
  const [cellD, setCellD] = useState(SIGNAL_SCENARIOS[0].d);
  const [sigNotes, setSigNotes] = useState(assessment.signalNotes || '');

  const sigStats = useMemo(
    () => calculateDisproportionality(cellA, cellB, cellC, cellD),
    [cellA, cellB, cellC, cellD]
  );

  const progress = computeWeightedProgress();

  const handleSaveSignal = async () => {
    setSaving(true);
    try {
      await saveAssessment({
        ...assessment,
        signalLabCompleted: true,
        signalNotes: sigNotes,
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSaveViva = async () => {
    setSaving(true);
    try {
      await saveAssessment({
        ...assessment,
        vivaSelfChecks: vivaChecks,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-[1280px] mx-auto space-y-5">
      {/* Header & Tabs */}
      <div className="no-print bg-[#16191F] border border-[#2A303B] rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-mono text-[#38BDF8] mb-1">Weeks 1–2, 11 &amp; 12 Competency Modules</p>
          <h1 className="text-2xl font-semibold text-[#F3F6FA]">Exam, Signal Lab &amp; Transcript</h1>
        </div>
        <div className="flex items-center gap-1 p-1 bg-[#0F1114] border border-[#2A303B] rounded-lg overflow-x-auto">
          {(
            [
              { id: 'quiz', label: 'Timed Exam (15%)' },
              { id: 'signal', label: 'Signal Trend Lab' },
              { id: 'exam', label: 'Week 12 Final Exam' },
              { id: 'transcript', label: 'Transcript & Viva' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`btn-tactile px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
                tab === t.id ? 'bg-[#38BDF8] text-[#08111A] font-semibold' : 'text-[#A3ADBC] hover:text-[#F3F6FA]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Tab 1: Closed Timed & Shuffled 360-Question Exam (kept mounted to preserve active timer/answers) */}
      <div className={tab === 'quiz' ? '' : 'hidden'}>
        <TimedQuizExam />
      </div>

      {/* Tab 2: Week 11 Safety Trend / Signal Detection Lab */}
      {tab === 'signal' && (
        <div className="view-enter bg-[#16191F] border border-[#2A303B] rounded-xl p-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-[#F3F6FA]">Introductory Safety Trend &amp; Signal Lab (PRR &amp; ROR)</h2>
              <p className="text-xs text-[#A3ADBC] mt-0.5">
                Explore how individual ICSRs aggregate into quantitative disproportionality signals supporting PSUR/PBRER/RMP evaluation.
              </p>
            </div>
            <div className="flex items-center gap-1 p-1 bg-[#0F1114] border border-[#2A303B] rounded-lg">
              {SIGNAL_SCENARIOS.map((sc, i) => (
                <button
                  key={sc.id}
                  type="button"
                  onClick={() => {
                    setSelectedSigIdx(i);
                    setCellA(sc.a); setCellB(sc.b); setCellC(sc.c); setCellD(sc.d);
                  }}
                  className={`btn-tactile px-2.5 py-1 text-[11px] font-medium rounded-md cursor-pointer whitespace-nowrap ${
                    selectedSigIdx === i ? 'bg-[#38BDF8] text-[#08111A] font-semibold' : 'text-[#A3ADBC]'
                  }`}
                >
                  Scenario {i + 1}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-6 space-y-4">
              <div className="p-3.5 bg-[#0F1114] border border-[#2A303B] rounded-lg text-xs">
                <p className="font-semibold text-[#F3F6FA]">
                  {SIGNAL_SCENARIOS[selectedSigIdx].drug} × {SIGNAL_SCENARIOS[selectedSigIdx].event}
                </p>
                <p className="text-[#A3ADBC] mt-1">{SIGNAL_SCENARIOS[selectedSigIdx].clinicalNote}</p>
              </div>
              <table className="w-full text-xs border border-[#2A303B] rounded-lg overflow-hidden bg-[#0F1114]">
                <thead className="bg-[#12151A] text-[#A3ADBC] border-b border-white/[0.08]">
                  <tr>
                    <th className="p-3 text-left">2×2 Database Matrix</th>
                    <th className="p-3 text-left">Target Event</th>
                    <th className="p-3 text-left">All Other Events</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  <tr>
                    <td className="p-3 font-semibold text-[#F3F6FA]">Target Drug</td>
                    <td className="p-3">
                      <label className="text-[10px] text-[#7A8597] block mb-1">Cell a</label>
                      <input type="number" min={0} value={cellA} onChange={(e) => setCellA(Number(e.target.value))} className="w-24 px-2 py-1 font-mono bg-[#16191F] text-[#F3F6FA] border border-[#2A303B] rounded tabular-nums" />
                    </td>
                    <td className="p-3">
                      <label className="text-[10px] text-[#7A8597] block mb-1">Cell b</label>
                      <input type="number" min={0} value={cellB} onChange={(e) => setCellB(Number(e.target.value))} className="w-24 px-2 py-1 font-mono bg-[#16191F] text-[#F3F6FA] border border-[#2A303B] rounded tabular-nums" />
                    </td>
                  </tr>
                  <tr>
                    <td className="p-3 font-semibold text-[#F3F6FA]">All Other Drugs</td>
                    <td className="p-3">
                      <label className="text-[10px] text-[#7A8597] block mb-1">Cell c</label>
                      <input type="number" min={0} value={cellC} onChange={(e) => setCellC(Number(e.target.value))} className="w-24 px-2 py-1 font-mono bg-[#16191F] text-[#F3F6FA] border border-[#2A303B] rounded tabular-nums" />
                    </td>
                    <td className="p-3">
                      <label className="text-[10px] text-[#7A8597] block mb-1">Cell d</label>
                      <input type="number" min={0} value={cellD} onChange={(e) => setCellD(Number(e.target.value))} className="w-24 px-2 py-1 font-mono bg-[#16191F] text-[#F3F6FA] border border-[#2A303B] rounded tabular-nums" />
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div className="lg:col-span-6 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="p-4 bg-[#0F1114] border border-[#2A303B] rounded-xl">
                  <p className="text-xs text-[#A3ADBC]">PRR (Proportional Reporting Ratio)</p>
                  <p className="font-mono text-2xl font-semibold text-[#38BDF8] tabular-nums mt-1">{sigStats.prr}</p>
                </div>
                <div className="p-4 bg-[#0F1114] border border-[#2A303B] rounded-xl">
                  <p className="text-xs text-[#A3ADBC]">ROR (Reporting Odds Ratio)</p>
                  <p className="font-mono text-2xl font-semibold text-[#F3F6FA] tabular-nums mt-1">{sigStats.ror}</p>
                  <p className="font-mono text-[11px] text-[#7A8597] tabular-nums">95% CI: {sigStats.rorCiLow} – {sigStats.rorCiHigh}</p>
                </div>
                <div className="p-4 bg-[#0F1114] border border-[#2A303B] rounded-xl">
                  <p className="text-xs text-[#A3ADBC]">Yates Chi-Square (χ²)</p>
                  <p className="font-mono text-2xl font-semibold text-[#F3F6FA] tabular-nums mt-1">{sigStats.chiSquare}</p>
                </div>
                <div className={`p-4 border rounded-xl ${sigStats.isStatisticalSignal ? 'bg-[#F43F5E]/10 border-[#FB7185]/40' : 'bg-[#10B981]/10 border-[#34D399]/40'}`}>
                  <p className="text-xs text-[#CBD5E1]">Disproportionality Rule</p>
                  <p className={`text-sm font-semibold mt-1.5 ${sigStats.isStatisticalSignal ? 'text-[#FB7185]' : 'text-[#34D399]'}`}>
                    {sigStats.isStatisticalSignal ? 'Signal Threshold Met' : 'No Statistical Signal'}
                  </p>
                  <p className="text-[11px] text-[#A3ADBC] mt-0.5">Rule: n ≥ 3, PRR ≥ 2, χ² ≥ 4</p>
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-semibold text-[#CBD5E1] block">Safety Trend Summary Note</label>
                <textarea
                  rows={3}
                  value={sigNotes}
                  onChange={(e) => setSigNotes(e.target.value)}
                  placeholder="Explain whether this statistical finding warrants clinical case-series review or inclusion in an RMP/PBRER..."
                  className="w-full px-3 py-2 text-xs border border-[#2A303B] rounded-lg bg-[#0F1114] text-[#F3F6FA] placeholder-[#7A8597] focus:border-[#38BDF8] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleSaveSignal}
                  disabled={saving}
                  className="btn-tactile inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#08111A] bg-[#38BDF8] rounded-lg hover:bg-[#7DD3FC] cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  Save Signal Lab Summary
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tab 3: Week 12 Final Exam */}
      {tab === 'exam' && (
        <div
          className="view-enter border border-[#38BDF8]/30 rounded-xl p-8 max-w-3xl space-y-6"
          style={{ background: 'linear-gradient(150deg, #16191F 0%, #0C2538 100%)' }}
        >
          <div>
            <p className="text-xs font-mono text-[#38BDF8] mb-1">Week 12 · Skills-Based Practical Assessment</p>
            <h2 className="text-2xl font-semibold text-[#F3F6FA]">Final Comprehensive ICSR Case</h2>
            <p className="text-sm text-[#A3ADBC] mt-2 leading-relaxed">
              Complete the unfamiliar multi-event Amiodarone / QTc prolongation case from source document review through validity, duplicate elimination, E2B(R3) extraction, coding, causality, narrative, follow-up, and self-QC.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 border-y border-white/[0.1] py-5 text-xs">
            <div>
              <p className="text-[#A3ADBC]">Current Exam Score</p>
              <p className="font-mono text-xl font-semibold text-[#F3F6FA] tabular-nums mt-0.5">
                {progress.finalExamSubmitted ? `${progress.finalExamAccuracy}%` : 'Not started'}
              </p>
            </div>
            <div>
              <p className="text-[#A3ADBC]">Critical Errors</p>
              <p className="font-mono text-xl font-semibold text-[#F3F6FA] tabular-nums mt-0.5">
                {progress.finalExamSubmitted ? progress.finalExamCritErrors : '—'}
              </p>
            </div>
            <div>
              <p className="text-[#A3ADBC]">Completion Gate</p>
              <p className="text-sm font-semibold text-[#38BDF8] mt-1">≥ 90% &amp; 0 Critical</p>
            </div>
          </div>

          {week12Unlocked ? (
            <button
              type="button"
              onClick={() => onOpenCase('PV-FINAL-EXAM')}
              className="btn-tactile inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-[#08111A] bg-[#38BDF8] rounded-lg hover:bg-[#7DD3FC] cursor-pointer"
            >
              Launch Final Exam Case
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <div className="bg-[#0F1114]/80 border border-[#FBBF24]/30 rounded-lg p-4 flex items-start gap-3 text-xs text-[#FDE68A]">
              <Lock className="w-4 h-4 text-[#FBBF24] shrink-0 mt-0.5" />
              <p>
                <strong>Week 12 Final Exam is locked.</strong> Complete at least 2 cases (≥{minPassAccuracy}% accuracy) in each week through Week 11. Your current active window is <strong>Week {unlockedWeek}</strong> ({activeWeekInfo?.passed ?? 0}/{activeWeekInfo?.required ?? 2} passed).
              </p>
            </div>
          )}
        </div>
      )}

      {/* Tab 4: Viva Prep & Printable Competency Transcript */}
      {tab === 'transcript' && (
        <div className="view-enter space-y-6">
          <div className="no-print bg-[#16191F] border border-[#2A303B] rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-[#F3F6FA]">Technical Viva Readiness Checklist</h2>
                <p className="text-xs text-[#A3ADBC]">Self-assess the 8 core interview topics before your mentor viva session</p>
              </div>
              <button
                type="button"
                onClick={handleSaveViva}
                disabled={saving}
                className="btn-tactile inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#08111A] bg-[#38BDF8] rounded-lg hover:bg-[#7DD3FC] cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                Save Checklist
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {VIVA_PREP_CHECKLIST.map((item) => (
                <label key={item.id} className="flex items-start gap-2.5 p-3 bg-[#0F1114] border border-[#2A303B] rounded-lg text-xs cursor-pointer hover:border-[#38BDF8]/40 transition-colors">
                  <input
                    type="checkbox"
                    checked={Boolean(vivaChecks[item.id])}
                    onChange={(e) => setVivaChecks((p) => ({ ...p, [item.id]: e.target.checked }))}
                    className="mt-0.5 accent-[#34D399]"
                  />
                  <span className="text-[#CBD5E1] leading-snug">{item.prompt}</span>
                </label>
              ))}
            </div>
          </div>

          {/* Printable Transcript */}
          <div className="print-full bg-[#16191F] border border-[#2A303B] rounded-xl p-8 space-y-6">
            <div className="flex items-start justify-between gap-4 pb-5 border-b border-white/[0.08]">
              <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                <div className="bg-[#0B0D10] border border-white/10 rounded-lg px-3 py-2 shrink-0">
                  <ArzonBrandLockup theme="dark" fullWallpaper compact />
                </div>
                <div>
                  <p className="text-xs font-mono text-[#38BDF8]">Arzon Vigilance Lab · Official Record</p>
                  <h2 className="text-2xl font-semibold text-[#F3F6FA] mt-0.5">Competency Transcript &amp; Skills-Gap Record</h2>
                  <p className="text-xs text-[#A3ADBC] mt-1">
                    {profile?.fullName} · {profile?.degree} · {profile?.cohort} · Target Role: {profile?.targetRole}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => window.print()}
                className="no-print btn-tactile inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#F3F6FA] bg-[#0F1114] border border-[#2A303B] rounded-lg hover:border-[#38BDF8]/50 cursor-pointer shrink-0"
              >
                <Printer className="w-3.5 h-3.5" />
                Print / Save PDF
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
              {ASSESSMENT_WEIGHTS.map((w) => {
                const earned = (progress as Record<string, number | boolean>)[w.key] as number;
                return (
                  <div key={w.key} className="p-3 bg-[#0F1114] border border-[#2A303B] rounded-lg">
                    <p className="text-[11px] text-[#A3ADBC] leading-snug">{w.label}</p>
                    <p className="font-mono text-lg font-semibold text-[#38BDF8] tabular-nums mt-1">
                      {earned} / {w.weight}
                    </p>
                  </div>
                );
              })}
            </div>

            <div className="space-y-2 text-xs">
              <p className="font-semibold text-[#F3F6FA]">Arzon Completion Standards</p>
              <ul className="space-y-1 text-[#CBD5E1]">
                {COMPLETION_CRITERIA.map((c) => (
                  <li key={c} className="flex items-center gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#38BDF8] shrink-0" />
                    {c}
                  </li>
                ))}
              </ul>
            </div>

            {trainerReview && (
              <div className="p-4 bg-[#38BDF8]/10 border border-[#38BDF8]/30 rounded-lg text-xs space-y-1">
                <p className="font-semibold text-[#F3F6FA]">
                  Trainer Evaluation — Status: <span className="capitalize text-[#38BDF8]">{trainerReview.completionStatus.replace('_', ' ')}</span> · Viva Score: {trainerReview.vivaScore}/15
                </p>
                <p className="text-[#CBD5E1]">{trainerReview.notes || 'No trainer notes yet.'}</p>
              </div>
            )}

            <p className="text-[11px] text-[#7A8597] pt-4 border-t border-white/[0.08]">{TRANSPARENCY_DISCLAIMER}</p>
          </div>
        </div>
      )}
    </div>
  );
}
