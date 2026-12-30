import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  Flag,
  Play,
  RotateCcw,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useWorkspace } from '../contexts/WorkspaceContext';
import { QUIZ_QUESTION_BANK } from '../data/quizBank';
import {
  buildShuffledExam,
  EXAM_DURATION_SECONDS,
  EXAM_QUESTION_COUNT,
  formatTimer,
  type PreparedExamQuestion,
} from '../lib/quizEngine';
import type { QuizQuestion } from '../types/pv';

type ExamMode = 'lobby' | 'active' | 'review';

const CATEGORY_ORDER: QuizQuestion['category'][] = [
  'Fundamentals',
  'ICH & GVP',
  'PvPI / CDSCO',
  'Coding & Assessment',
  'Quality & Ops',
];

export function TimedQuizExam() {
  const { profile, firebaseUser } = useAuth();
  const { assessment, saveAssessment } = useWorkspace();

  const [mode, setMode] = useState<ExamMode>('lobby');
  const [attemptSeed, setAttemptSeed] = useState<string>(assessment.quizAttemptSeed || '');
  const [questions, setQuestions] = useState<PreparedExamQuestion[]>([]);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [flagged, setFlagged] = useState<Record<string, boolean>>({});
  const [currentIdx, setCurrentIdx] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(EXAM_DURATION_SECONDS);
  const [saving, setSaving] = useState(false);
  const [confirmSubmit, setConfirmSubmit] = useState(false);
  const [lastResult, setLastResult] = useState<{
    score: number;
    correct: number;
    total: number;
    timeSpentSec: number;
    timedOut: boolean;
  } | null>(null);

  const timerRef = useRef<number | null>(null);
  const submittedRef = useRef(false);
  const startedAtRef = useRef<number>(Date.now());
  const draftKey = `arzon_pv_quiz_draft_${firebaseUser?.uid || 'anon'}`;

  // Restore in-progress exam across page refresh
  useEffect(() => {
    try {
      const raw = window.sessionStorage.getItem(draftKey);
      if (!raw) return;
      const saved = JSON.parse(raw) as {
        attemptSeed?: string;
        startedAtMs?: number;
        answers?: Record<string, number>;
        flagged?: Record<string, boolean>;
        currentIdx?: number;
      };
      if (!saved?.attemptSeed || !saved?.startedAtMs) return;
      const elapsed = Math.floor((Date.now() - saved.startedAtMs) / 1000);
      const remaining = EXAM_DURATION_SECONDS - elapsed;
      if (remaining <= 0) {
        window.sessionStorage.removeItem(draftKey);
        return;
      }
      const prepared = buildShuffledExam(QUIZ_QUESTION_BANK, saved.attemptSeed, EXAM_QUESTION_COUNT);
      submittedRef.current = false;
      startedAtRef.current = saved.startedAtMs;
      setAttemptSeed(saved.attemptSeed);
      setQuestions(prepared);
      setAnswers(saved.answers || {});
      setFlagged(saved.flagged || {});
      setCurrentIdx(Math.min(prepared.length - 1, Math.max(0, saved.currentIdx || 0)));
      setSecondsLeft(remaining);
      setMode('active');
    } catch {
      // ignore corrupt storage
    }
  }, [draftKey]);

  // Persist active exam state on change
  useEffect(() => {
    if (mode !== 'active' || !attemptSeed) return;
    try {
      window.sessionStorage.setItem(
        draftKey,
        JSON.stringify({
          attemptSeed,
          startedAtMs: startedAtRef.current,
          answers,
          flagged,
          currentIdx,
        })
      );
    } catch {
      // ignore storage errors
    }
  }, [mode, attemptSeed, answers, flagged, currentIdx, draftKey]);

  const bankCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const q of QUIZ_QUESTION_BANK) {
      counts[q.category] = (counts[q.category] || 0) + 1;
    }
    return counts;
  }, []);

  const submitExam = useCallback(
    async (timedOut = false) => {
      if (submittedRef.current) return;
      submittedRef.current = true;
      if (timerRef.current) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
      setConfirmSubmit(false);
      setSaving(true);
      try {
        let correct = 0;
        for (const q of questions) {
          if (answers[q.id] === q.correctIndex) correct++;
        }
        const total = questions.length || EXAM_QUESTION_COUNT;
        const score = Math.round((correct / total) * 100);
        const timeSpentSec = Math.max(1, EXAM_DURATION_SECONDS - secondsLeft);
        const bestScore = Math.max(score, assessment.quizBestScore ?? assessment.quizScore ?? 0);

        await saveAssessment({
          ...assessment,
          quizAnswers: answers,
          quizSubmitted: true,
          quizScore: bestScore,
          quizBestScore: bestScore,
          quizAttempts: (assessment.quizAttempts ?? (assessment.quizSubmitted ? 1 : 0)) + 1,
          quizAttemptSeed: attemptSeed,
          quizTimeSpentSec: timeSpentSec,
          quizCorrectCount: correct,
          quizTotalQuestions: total,
        });

        try {
          window.sessionStorage.removeItem(draftKey);
        } catch {
          // ignore
        }
        setLastResult({ score, correct, total, timeSpentSec, timedOut });
        setMode('review');
      } finally {
        setSaving(false);
      }
    },
    [answers, assessment, attemptSeed, draftKey, questions, saveAssessment, secondsLeft]
  );

  // Live countdown ticker when exam is active
  useEffect(() => {
    if (mode !== 'active') return;
    timerRef.current = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          if (timerRef.current) window.clearInterval(timerRef.current);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => {
      if (timerRef.current) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [mode]);

  // Auto-submit on timeout
  useEffect(() => {
    if (mode === 'active' && secondsLeft === 0 && !submittedRef.current) {
      submitExam(true);
    }
  }, [mode, secondsLeft, submitExam]);

  const startNewExam = () => {
    const uidPart = firebaseUser?.uid || profile?.email || 'student';
    const nextAttemptNum = (assessment.quizAttempts ?? 0) + 1;
    const newSeed = `${uidPart}::attempt-${nextAttemptNum}::${Date.now()}`;
    const prepared = buildShuffledExam(QUIZ_QUESTION_BANK, newSeed, EXAM_QUESTION_COUNT);

    submittedRef.current = false;
    startedAtRef.current = Date.now();
    setAttemptSeed(newSeed);
    setQuestions(prepared);
    setAnswers({});
    setFlagged({});
    setCurrentIdx(0);
    setSecondsLeft(EXAM_DURATION_SECONDS);
    setConfirmSubmit(false);
    setLastResult(null);
    setMode('active');
  };

  const openSavedReview = () => {
    if (!assessment.quizAttemptSeed) return;
    const prepared = buildShuffledExam(
      QUIZ_QUESTION_BANK,
      assessment.quizAttemptSeed,
      assessment.quizTotalQuestions || EXAM_QUESTION_COUNT
    );
    setQuestions(prepared);
    setAnswers(assessment.quizAnswers || {});
    setLastResult({
      score: Math.round(
        ((assessment.quizCorrectCount ?? 0) / (assessment.quizTotalQuestions || EXAM_QUESTION_COUNT)) * 100
      ) || assessment.quizScore,
      correct: assessment.quizCorrectCount ?? 0,
      total: assessment.quizTotalQuestions || EXAM_QUESTION_COUNT,
      timeSpentSec: assessment.quizTimeSpentSec ?? 0,
      timedOut: false,
    });
    setMode('review');
  };

  const answeredCount = questions.filter((q) => answers[q.id] !== undefined).length;
  const flaggedCount = questions.filter((q) => flagged[q.id]).length;

  const categoryBreakdown = useMemo(() => {
    return CATEGORY_ORDER.map((cat) => {
      const catQs = questions.filter((q) => q.category === cat);
      const right = catQs.filter((q) => answers[q.id] === q.correctIndex).length;
      return {
        category: cat,
        correct: right,
        total: catQs.length,
        pct: catQs.length > 0 ? Math.round((right / catQs.length) * 100) : 0,
      };
    }).filter((c) => c.total > 0);
  }, [questions, answers]);

  // === VIEW 1: EXAM LOBBY (Closed until student clicks Start Timed Exam) ===
  if (mode === 'lobby') {
    const hasHistory = assessment.quizSubmitted;
    return (
      <div className="view-enter space-y-5">
        {/* Clean Architectural Hero Banner (No AI photo) */}
        <section
          className="relative overflow-hidden rounded-2xl border border-[#2A303B]"
          style={{
            background:
              'radial-gradient(ellipse 65% 110% at 88% 20%, rgba(56,189,248,0.14), transparent 62%), radial-gradient(ellipse 50% 90% at 15% 100%, rgba(16,185,129,0.09), transparent 65%), linear-gradient(120deg, #10141A 0%, #161B23 100%)',
          }}
        >

          <div className="relative p-7 lg:p-10 max-w-2xl space-y-5">
            <p className="font-mono text-xs text-[#38BDF8]">
              Proctored Self-Assessment <span className="text-[#475569] mx-1">·</span> 15% Assessment Weight
            </p>
            <h2 className="text-3xl font-semibold text-[#F3F6FA] leading-tight">
              PV Knowledge &amp; Regulatory Timed Exam
            </h2>
            <p className="text-sm text-[#CBD5E1] leading-relaxed">
              Each time you launch the exam, Arzon Vigilance Lab draws a fresh, unique set of{' '}
              <strong className="text-[#F3F6FA]">{EXAM_QUESTION_COUNT} shuffled questions</strong> (5 per syllabus module) from our{' '}
              <strong className="text-[#F3F6FA]">{QUIZ_QUESTION_BANK.length}-question bank</strong> — with randomized option order and a strict{' '}
              <strong className="text-[#F3F6FA]">20-minute countdown timer</strong>.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={startNewExam}
                className="btn-tactile inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-[#08111A] bg-[#38BDF8] rounded-lg hover:bg-[#7DD3FC] cursor-pointer whitespace-nowrap"
              >
                <Play className="w-4 h-4" />
                {hasHistory ? 'Start New Shuffled Attempt' : 'Start Timed Exam'}
              </button>
              {hasHistory && assessment.quizAttemptSeed && (
                <button
                  type="button"
                  onClick={openSavedReview}
                  className="btn-tactile inline-flex items-center gap-2 px-4 py-3 text-sm font-semibold text-[#F3F6FA] bg-[#16191F]/90 border border-white/15 rounded-lg hover:border-[#38BDF8]/50 cursor-pointer whitespace-nowrap"
                >
                  Review Last Attempt
                </button>
              )}
            </div>
          </div>
        </section>

        {/* Key Specs Strip */}
        <section className="grid grid-cols-2 lg:grid-cols-4 bg-[#16191F] border border-[#2A303B] rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-[#2A303B]">
          <div className="p-5">
            <p className="text-xs text-[#A3ADBC]">Question Bank Size</p>
            <p className="font-mono text-2xl font-semibold text-[#38BDF8] tabular-nums mt-1">
              {QUIZ_QUESTION_BANK.length}
            </p>
            <p className="text-[11px] text-[#7A8597] mt-0.5">Unique syllabus MCQs</p>
          </div>
          <div className="p-5">
            <p className="text-xs text-[#A3ADBC]">Questions Per Attempt</p>
            <p className="font-mono text-2xl font-semibold text-[#F3F6FA] tabular-nums mt-1">
              {EXAM_QUESTION_COUNT}
            </p>
            <p className="text-[11px] text-[#7A8597] mt-0.5">5 balanced per module</p>
          </div>
          <div className="p-5">
            <p className="text-xs text-[#A3ADBC]">Countdown Timer</p>
            <p className="font-mono text-2xl font-semibold text-[#F3F6FA] tabular-nums mt-1">
              20:00
            </p>
            <p className="text-[11px] text-[#7A8597] mt-0.5">Auto-submits at 00:00</p>
          </div>
          <div className="p-5">
            <p className="text-xs text-[#A3ADBC]">Your Best Score</p>
            <p className="font-mono text-2xl font-semibold text-[#34D399] tabular-nums mt-1">
              {hasHistory ? `${assessment.quizBestScore ?? assessment.quizScore}%` : '—'}
            </p>
            <p className="text-[11px] text-[#7A8597] mt-0.5">
              {hasHistory ? `${assessment.quizAttempts ?? 1} attempt(s) logged` : 'Not attempted yet'}
            </p>
          </div>
        </section>

        {/* Question Bank Pool Breakdown + Exam Instructions */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 bg-[#16191F] border border-[#2A303B] rounded-xl p-6 space-y-4">
            <div>
              <h3 className="text-base font-semibold text-[#F3F6FA]">Balanced Question Bank Coverage</h3>
              <p className="text-xs text-[#7A8597] mt-0.5">
                Every student receives a different randomized draw across all 5 categories
              </p>
            </div>
            <div className="space-y-3.5">
              {CATEGORY_ORDER.map((cat) => {
                const count = bankCounts[cat] || 0;
                const pct = Math.round((count / QUIZ_QUESTION_BANK.length) * 100);
                return (
                  <div key={cat}>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="font-medium text-[#CBD5E1]">{cat}</span>
                      <span className="font-mono text-[#A3ADBC] tabular-nums">
                        {count} questions in pool · 5 drawn
                      </span>
                    </div>
                    <div className="h-2 w-full bg-[#0F1114] rounded-full overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-[#0284C7] to-[#38BDF8] rounded-full"
                        style={{ width: `${Math.min(100, pct * 4.5)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-5 bg-[#16191F] border border-[#2A303B] rounded-xl p-6 space-y-4">
            <div className="flex items-center gap-2 text-[#38BDF8]">
              <ShieldCheck className="w-4 h-4" />
              <h3 className="text-base font-semibold text-[#F3F6FA]">Before You Begin</h3>
            </div>
            <ul className="space-y-3 text-xs text-[#CBD5E1] leading-relaxed">
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#34D399] shrink-0 mt-0.5" />
                <span>Timer starts immediately when you click <strong className="text-[#F3F6FA]">Start Timed Exam</strong> and cannot be paused.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#34D399] shrink-0 mt-0.5" />
                <span>Both question selection and A–D answer options are uniquely shuffled for your account and attempt.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#34D399] shrink-0 mt-0.5" />
                <span>Use the <strong className="text-[#F3F6FA]">Flag for Review</strong> button and question grid to revisit tricky questions before submitting.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#34D399] shrink-0 mt-0.5" />
                <span>Your <strong className="text-[#F3F6FA]">highest score</strong> counts toward the 15% Knowledge &amp; Regulatory assessment weight.</span>
              </li>
            </ul>
          </div>
        </section>
      </div>
    );
  }

  // === VIEW 2: ACTIVE TIMED EXAM RUNNER ===
  if (mode === 'active') {
    const q = questions[currentIdx];
    const progressPct = Math.round((answeredCount / questions.length) * 100);
    const urgent = secondsLeft <= 60;
    const warning = secondsLeft > 60 && secondsLeft <= 180;

    return (
      <div className="view-enter space-y-4">
        {/* Sticky Exam Header with Live Timer */}
        <div className="bg-[#16191F] border border-[#2A303B] rounded-xl overflow-hidden sticky top-[72px] z-20">
          <div className="px-4 lg:px-5 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 text-xs">
              <span className="font-mono font-semibold text-[#38BDF8] tabular-nums">
                Q {currentIdx + 1} / {questions.length}
              </span>
              <span className="text-[#475569]">·</span>
              <span className="text-[#A3ADBC]">{answeredCount} answered</span>
              {flaggedCount > 0 && (
                <>
                  <span className="text-[#475569]">·</span>
                  <span className="text-[#FBBF24]">{flaggedCount} flagged</span>
                </>
              )}
            </div>

            <div className="flex items-center gap-3">
              <div
                className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg border font-mono text-sm font-semibold tabular-nums ${
                  urgent
                    ? 'bg-[#F43F5E]/15 border-[#FB7185]/50 text-[#FB7185]'
                    : warning
                    ? 'bg-[#F59E0B]/15 border-[#FBBF24]/50 text-[#FBBF24]'
                    : 'bg-[#0F1114] border-[#2A303B] text-[#F3F6FA]'
                }`}
              >
                <Clock className="w-4 h-4" />
                {formatTimer(secondsLeft)}
              </div>

              <button
                type="button"
                onClick={() => setConfirmSubmit(true)}
                disabled={saving}
                className="btn-tactile px-4 py-1.5 text-xs font-semibold text-[#08111A] bg-[#38BDF8] rounded-lg hover:bg-[#7DD3FC] cursor-pointer whitespace-nowrap"
              >
                Finish &amp; Submit
              </button>
            </div>
          </div>
          <div className="h-[3px] w-full bg-[#0F1114]">
            <div
              className="h-full bg-gradient-to-r from-[#0284C7] to-[#38BDF8] transition-all duration-200"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        {/* Main Split Layout: Single Question + Question Navigator Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-8 bg-[#16191F] border border-[#2A303B] rounded-xl p-6 lg:p-8 space-y-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="font-mono text-[11px] text-[#38BDF8] mb-2">
                  {q.category} <span className="text-[#475569] mx-1">·</span> Question {currentIdx + 1} of {questions.length}
                </p>
                <h2 className="text-lg lg:text-xl font-semibold text-[#F3F6FA] leading-snug">
                  {q.question}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setFlagged((prev) => ({ ...prev, [q.id]: !prev[q.id] }))}
                className={`btn-tactile inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium cursor-pointer whitespace-nowrap shrink-0 ${
                  flagged[q.id]
                    ? 'bg-[#F59E0B]/15 border-[#FBBF24]/50 text-[#FBBF24]'
                    : 'bg-[#0F1114] border-[#2A303B] text-[#A3ADBC] hover:text-[#F3F6FA]'
                }`}
              >
                <Flag className="w-3.5 h-3.5" />
                {flagged[q.id] ? 'Flagged' : 'Flag'}
              </button>
            </div>

            <div className="space-y-3">
              {q.options.map((opt, optIdx) => {
                const selected = answers[q.id] === optIdx;
                const letter = ['A', 'B', 'C', 'D'][optIdx] || String(optIdx + 1);
                return (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: optIdx }))}
                    className={`btn-tactile w-full p-4 rounded-xl border text-left flex items-start gap-3.5 cursor-pointer transition-colors ${
                      selected
                        ? 'bg-[#38BDF8]/12 border-[#38BDF8] text-[#F3F6FA]'
                        : 'bg-[#0F1114] border-[#2A303B] text-[#CBD5E1] hover:border-white/25 hover:bg-[#1E232B]/70'
                    }`}
                  >
                    <span
                      className={`w-7 h-7 rounded-md flex items-center justify-center font-mono text-xs font-semibold shrink-0 border ${
                        selected
                          ? 'bg-[#38BDF8] text-[#08111A] border-[#38BDF8]'
                          : 'bg-[#16191F] text-[#A3ADBC] border-[#2A303B]'
                      }`}
                    >
                      {letter}
                    </span>
                    <span className="text-sm leading-relaxed pt-0.5">{opt}</span>
                  </button>
                );
              })}
            </div>

            <div className="pt-5 border-t border-white/[0.08] flex items-center justify-between gap-3">
              <button
                type="button"
                disabled={currentIdx === 0}
                onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
                className="btn-tactile inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#F3F6FA] bg-[#0F1114] border border-[#2A303B] rounded-lg hover:border-[#38BDF8]/50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Previous
              </button>

              {currentIdx < questions.length - 1 ? (
                <button
                  type="button"
                  onClick={() => setCurrentIdx((i) => Math.min(questions.length - 1, i + 1))}
                  className="btn-tactile inline-flex items-center gap-1.5 px-5 py-2 text-xs font-semibold text-[#08111A] bg-[#38BDF8] rounded-lg hover:bg-[#7DD3FC] cursor-pointer"
                >
                  Next Question
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmSubmit(true)}
                  className="btn-tactile inline-flex items-center gap-1.5 px-5 py-2 text-xs font-semibold text-[#08111A] bg-[#34D399] rounded-lg hover:bg-[#6EE7B7] cursor-pointer"
                >
                  Review &amp; Submit Exam
                  <CheckCircle2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Question Navigator Grid */}
          <aside className="lg:col-span-4 bg-[#16191F] border border-[#2A303B] rounded-xl p-5 space-y-4">
            <h3 className="text-xs font-semibold text-[#F3F6FA]">Question Navigator</h3>
            <div className="grid grid-cols-5 gap-2">
              {questions.map((item, idx) => {
                const isCurr = idx === currentIdx;
                const isAns = answers[item.id] !== undefined;
                const isFlag = Boolean(flagged[item.id]);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setCurrentIdx(idx)}
                    className={`btn-tactile h-9 rounded-lg font-mono text-xs font-semibold border cursor-pointer tabular-nums relative ${
                      isCurr
                        ? 'bg-[#F3F6FA] text-[#08111A] border-[#F3F6FA]'
                        : isFlag
                        ? 'bg-[#F59E0B]/20 text-[#FBBF24] border-[#FBBF24]/50'
                        : isAns
                        ? 'bg-[#38BDF8]/18 text-[#38BDF8] border-[#38BDF8]/40'
                        : 'bg-[#0F1114] text-[#7A8597] border-[#2A303B] hover:border-white/25'
                    }`}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>
            <div className="pt-3 border-t border-white/[0.08] grid grid-cols-2 gap-2 text-[11px] text-[#A3ADBC]">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#38BDF8]/40 border border-[#38BDF8]/60" /> Answered ({answeredCount})
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#F59E0B]/30 border border-[#FBBF24]/60" /> Flagged ({flaggedCount})
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#0F1114] border border-[#2A303B]" /> Unanswered ({questions.length - answeredCount})
              </span>
            </div>
          </aside>
        </div>

        {/* In-App Submit Confirmation Modal */}
        {confirmSubmit && (
          <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="view-enter max-w-md w-full bg-[#16191F] border border-[#2A303B] rounded-2xl p-6 space-y-4">
              <div className="flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-[#FBBF24] shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-lg font-semibold text-[#F3F6FA]">Submit Timed Exam?</h3>
                  <p className="text-xs text-[#A3ADBC] mt-1 leading-relaxed">
                    You have answered <strong className="text-[#F3F6FA]">{answeredCount} of {questions.length}</strong> questions
                    {questions.length - answeredCount > 0 ? ` (${questions.length - answeredCount} left blank)` : ''}
                    {flaggedCount > 0 ? ` and flagged ${flaggedCount} for review` : ''}.
                    Time remaining: <strong className="font-mono text-[#38BDF8]">{formatTimer(secondsLeft)}</strong>.
                  </p>
                </div>
              </div>
              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setConfirmSubmit(false)}
                  className="btn-tactile px-4 py-2 text-xs font-semibold text-[#CBD5E1] bg-[#0F1114] border border-[#2A303B] rounded-lg hover:border-white/25 cursor-pointer"
                >
                  Continue Exam
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => submitExam(false)}
                  className="btn-tactile px-4 py-2 text-xs font-semibold text-[#08111A] bg-[#38BDF8] rounded-lg hover:bg-[#7DD3FC] cursor-pointer disabled:opacity-60"
                >
                  {saving ? 'Grading...' : 'Submit & View Results'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // === VIEW 3: GRADED RESULTS & FULL EXPLANATION REVIEW ===
  const resScore = lastResult?.score ?? assessment.quizScore;
  const passed = resScore >= 70;

  return (
    <div className="view-enter space-y-5">
      <section className="bg-[#16191F] border border-[#2A303B] rounded-2xl p-6 lg:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div>
          <p className="font-mono text-xs text-[#38BDF8] mb-1">
            {lastResult?.timedOut ? 'Time Expired — Auto-Submitted' : 'Timed Exam Completed'} · Shuffled Set of {questions.length}
          </p>
          <h2 className="text-3xl font-semibold text-[#F3F6FA]">
            Score: <span className={passed ? 'text-[#34D399]' : 'text-[#FBBF24]'}>{resScore}%</span>
          </h2>
          <p className="text-sm text-[#A3ADBC] mt-1">
            {lastResult?.correct ?? 0} of {lastResult?.total ?? questions.length} correct · Completed in{' '}
            <span className="font-mono text-[#F3F6FA]">{formatTimer(lastResult?.timeSpentSec ?? 0)}</span> · Best on record:{' '}
            <span className="font-mono text-[#38BDF8]">{assessment.quizBestScore ?? assessment.quizScore}%</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setMode('lobby')}
            className="btn-tactile px-4 py-2.5 text-xs font-semibold text-[#F3F6FA] bg-[#0F1114] border border-[#2A303B] rounded-lg hover:border-[#38BDF8]/50 cursor-pointer"
          >
            Back to Exam Lobby
          </button>
          <button
            type="button"
            onClick={startNewExam}
            className="btn-tactile inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-[#08111A] bg-[#38BDF8] rounded-lg hover:bg-[#7DD3FC] cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Retake with New Shuffle
          </button>
        </div>
      </section>

      {/* Category Breakdown */}
      <section className="bg-[#16191F] border border-[#2A303B] rounded-xl p-6 space-y-4">
        <h3 className="text-base font-semibold text-[#F3F6FA]">Performance by Syllabus Category</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {categoryBreakdown.map((c) => (
            <div key={c.category} className="p-4 rounded-xl bg-[#0F1114] border border-[#2A303B]">
              <p className="text-xs font-medium text-[#CBD5E1] mb-1 truncate">{c.category}</p>
              <p className="font-mono text-xl font-semibold text-[#F3F6FA] tabular-nums">
                {c.correct}/{c.total}
              </p>
              <div className="mt-2 h-1.5 w-full bg-[#1E232B] rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full ${c.pct >= 70 ? 'bg-[#34D399]' : 'bg-[#FBBF24]'}`}
                  style={{ width: `${c.pct}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Detailed Answer Review */}
      <section className="bg-[#16191F] border border-[#2A303B] rounded-xl p-6 space-y-5">
        <h3 className="text-base font-semibold text-[#F3F6FA]">Question-by-Question Review</h3>
        <div className="divide-y divide-white/[0.07]">
          {questions.map((q, idx) => {
            const chosen = answers[q.id];
            const isCorrect = chosen === q.correctIndex;
            return (
              <div key={q.id} className="py-4 first:pt-0 last:pb-0 space-y-2">
                <div className="flex items-start justify-between gap-3">
                  <p className="text-sm font-medium text-[#F3F6FA]">
                    <span className="font-mono text-[#38BDF8] mr-2">{idx + 1}.</span>
                    {q.question}
                    <span className="ml-2 text-[11px] text-[#7A8597]">· {q.category}</span>
                  </p>
                  {isCorrect ? (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#34D399] whitespace-nowrap shrink-0">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Correct
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#FB7185] whitespace-nowrap shrink-0">
                      <XCircle className="w-3.5 h-3.5" /> {chosen === undefined ? 'Blank' : 'Incorrect'}
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#CBD5E1]">
                  <strong className="text-[#34D399]">Correct answer:</strong> {q.options[q.correctIndex]}
                  {!isCorrect && chosen !== undefined && (
                    <span className="text-[#FB7185]"> · <strong>Your pick:</strong> {q.options[chosen]}</span>
                  )}
                </p>
                <p className="text-xs text-[#A3ADBC] leading-relaxed">{q.explanation}</p>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
