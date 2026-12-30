import { useEffect, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Clock,
  FileCheck2,
  FileText,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';

interface PreviewStep {
  id: string;
  num: string;
  label: string;
  badge: string;
  title: string;
  summary: string;
  icon: typeof FileText;
  fields: Array<{ k: string; v: string; tone?: 'sky' | 'emerald' | 'amber' | 'neutral' }>;
}

const PREVIEW_STEPS: PreviewStep[] = [
  {
    id: 'intake',
    num: '01',
    label: 'Case Intake',
    badge: 'Incoming Report',
    title: 'Hospital Safety Report Logged',
    summary: 'Student opens a synthetic source document and extracts core clinical identifiers.',
    icon: FileText,
    fields: [
      { k: 'Case ID', v: 'ICSR-SYN-2026-041', tone: 'sky' },
      { k: 'Suspect Drug', v: 'Metoprolol Tartrate 50 mg', tone: 'neutral' },
      { k: 'Reported Event', v: 'Severe Bradycardia (42 bpm)', tone: 'amber' },
      { k: 'Reporter Type', v: 'Hospital Physician (HCP)', tone: 'neutral' },
    ],
  },
  {
    id: 'validity',
    num: '02',
    label: '4-Fact Check',
    badge: 'Validity Gate',
    title: 'ICH E2B Minimum Criteria Verified',
    summary: 'Confirm all 4 mandatory pillars before routing the case for processing.',
    icon: CheckCircle2,
    fields: [
      { k: '1. Patient', v: '58 y/o Male · Identified', tone: 'emerald' },
      { k: '2. Reporter', v: 'Dr. R. Rao · Verified HCP', tone: 'emerald' },
      { k: '3. Suspect Drug', v: 'Metoprolol · Oral OD', tone: 'emerald' },
      { k: '4. Adverse Event', v: 'Bradycardia · Serious', tone: 'emerald' },
    ],
  },
  {
    id: 'seriousness',
    num: '03',
    label: 'Day Zero & SLA',
    badge: 'Regulatory Clock',
    title: 'Seriousness & Deadline Locked',
    summary: 'Classify ICH seriousness criteria and calculate your 15-day expedited clock.',
    icon: Clock,
    fields: [
      { k: 'Day Zero', v: '12 Dec 2026 (Receipt)', tone: 'sky' },
      { k: 'Seriousness', v: 'Hospitalization Required', tone: 'amber' },
      { k: 'Submission Clock', v: '15-Day Expedited SLA', tone: 'sky' },
      { k: 'Due Date', v: '27 Dec 2026 · On Track', tone: 'emerald' },
    ],
  },
  {
    id: 'ready',
    num: '04',
    label: 'E2B(R3) Ready',
    badge: 'QC Passed',
    title: 'Audit-Ready Narrative & Portfolio File',
    summary: 'Submit concise MedDRA-coded narrative for Trainer QC review and unlock next week.',
    icon: FileCheck2,
    fields: [
      { k: 'MedDRA PT', v: 'Bradycardia (10006093)', tone: 'sky' },
      { k: 'Narrative QC', v: 'Chronology & Action Clear', tone: 'emerald' },
      { k: 'CAPA / Query', v: 'No Missing Follow-Ups', tone: 'emerald' },
      { k: 'Outcome', v: 'Ready for Submission · 96%', tone: 'emerald' },
    ],
  },
];

const TONE_CLASSES: Record<string, string> = {
  sky: 'text-[#7DD3FC]',
  emerald: 'text-[#34D399]',
  amber: 'text-[#FCD34D]',
  neutral: 'text-[#F3F6FA]',
};

/**
 * Interactive Hero Right-Panel:
 * Timer bar removed cleanly as requested; steps auto-cycle gently every 4.8s
 * with animated active tab pill/lift & sliding glowing indicator.
 */
export function HeroCasePreview() {
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused) return;
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;

    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % PREVIEW_STEPS.length);
    }, 4800);
    return () => window.clearInterval(timer);
  }, [paused]);

  const current = PREVIEW_STEPS[activeIndex];
  const Icon = current.icon;

  return (
    <div
      className="w-full rounded-2xl border border-[#2A303B] bg-[#14181F]/88 backdrop-blur-md shadow-[0_24px_60px_-24px_rgba(14,165,233,0.3)] flex flex-col overflow-hidden"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      {/* Simulated Workbench Top Chrome */}
      <div className="px-5 py-3.5 bg-[#0F1217]/95 border-b border-white/[0.08] flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <span className="flex items-center gap-1.5 shrink-0" aria-hidden="true">
            <span className="w-2.5 h-2.5 rounded-full bg-[#38BDF8]/80" />
            <span className="w-2.5 h-2.5 rounded-full bg-[#34D399]/70" />
            <span className="w-2.5 h-2.5 rounded-full bg-[#475569]" />
          </span>
          <span className="font-mono text-[11px] text-[#94A3B8] truncate ml-1.5">
            pv-workbench · synthetic-training-case
          </span>
        </div>
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#38BDF8]/10 border border-[#38BDF8]/25 text-[10px] font-mono font-medium text-[#7DD3FC] shrink-0">
          <Activity className="w-3 h-3" />
          Interactive Preview
        </span>
      </div>

      {/* Animated 4-Step Button Selector (NO timer progress bar above!) */}
      <div className="p-2 bg-[#0F1319] border-b border-white/[0.08]">
        <div className="relative grid grid-cols-4 gap-1.5">
          {/* Smooth sliding pill backdrop tracking the active step */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-0 bottom-0 left-0 rounded-lg bg-gradient-to-br from-[#38BDF8]/20 to-[#34D399]/18 border border-[#38BDF8]/55 shadow-[0_0_20px_-6px_rgba(56,189,248,0.65)] transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
            style={{
              width: 'calc((100% - 18px) / 4)',
              transform: `translateX(calc(${activeIndex} * (100% + 6px)))`,
            }}
          />
          {PREVIEW_STEPS.map((step, idx) => {
            const active = idx === activeIndex;
            const completed = idx < activeIndex;
            return (
              <button
                key={step.id}
                type="button"
                onClick={() => setActiveIndex(idx)}
                className={`relative z-10 px-2 sm:px-2.5 py-2.5 text-left rounded-lg cursor-pointer transition-all duration-300 ${
                  active
                    ? 'text-[#F3F6FA] -translate-y-0.5'
                    : 'text-[#7A8597] hover:text-[#CBD5E1]'
                }`}
              >
                <div className="flex items-center justify-between gap-1 mb-0.5">
                  <span
                    className={`inline-flex items-center justify-center px-1.5 py-0.5 rounded font-mono text-[9px] font-bold transition-all duration-300 ${
                      active
                        ? 'bg-[#38BDF8] text-[#08111A] scale-105 shadow-sm'
                        : completed
                        ? 'bg-[#34D399]/20 text-[#34D399]'
                        : 'bg-white/[0.05] text-[#64748B]'
                    }`}
                  >
                    {step.num}
                  </span>
                  {active && (
                    <span className="w-1.5 h-1.5 rounded-full bg-[#34D399] shadow-[0_0_8px_#34D399]" />
                  )}
                </div>
                <span
                  className={`block text-[11px] truncate transition-all duration-300 ${
                    active ? 'font-bold text-[#F3F6FA]' : 'font-medium'
                  }`}
                >
                  {step.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Active Simulated Case Stage */}
      <div className="flex-1 p-5 sm:p-6 flex flex-col justify-between gap-5">
        <div>
          <div className="flex items-start justify-between gap-4 mb-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#38BDF8]/12 border border-[#38BDF8]/30 flex items-center justify-center shrink-0">
                <Icon className="w-5 h-5 text-[#38BDF8]" />
              </div>
              <div>
                <p className="text-[11px] font-mono text-[#38BDF8] uppercase tracking-wider">
                  Step {current.num} · {current.badge}
                </p>
                <h3 className="text-base sm:text-lg font-semibold text-[#F3F6FA] leading-snug">
                  {current.title}
                </h3>
              </div>
            </div>
            <ShieldAlert className="w-4 h-4 text-[#34D399] shrink-0 mt-1" aria-hidden="true" />
          </div>

          <p className="text-xs text-[#A3ADBC] leading-relaxed mb-4">{current.summary}</p>

          {/* Key-Value Simulated Data Rows */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {current.fields.map((field) => (
              <div
                key={field.k}
                className="rounded-lg bg-[#0F1318]/90 border border-white/[0.07] px-3.5 py-2.5"
              >
                <p className="text-[10px] font-mono text-[#7A8597] mb-0.5">{field.k}</p>
                <p className={`text-xs font-semibold truncate ${TONE_CLASSES[field.tone || 'neutral']}`}>
                  {field.v}
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* Bottom Mini-Metrics Footer */}
        <div className="pt-4 border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-3 text-[11px]">
          <div className="flex items-center gap-2 text-[#CBD5E1]">
            <Sparkles className="w-3.5 h-3.5 text-[#38BDF8]" />
            <span className="font-semibold text-[#F3F6FA]">Learn it. Do it. Prove it.</span>
          </div>
          <span className="font-mono text-[#34D399] tabular-nums">
            33 Cases · 12 Articles · 360-Q Exam
          </span>
        </div>
      </div>
    </div>
  );
}
