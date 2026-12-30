import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Download,
  Lock,
  Plus,
  Save,
  Search,
} from 'lucide-react';
import { useWorkspace } from '../contexts/WorkspaceContext';
import { PROJECT_DELIVERABLES } from '../data/curriculum';
import { LITERATURE_ABSTRACTS } from '../data/literatureAndQuiz';
import { downloadTextFile } from '../lib/pvEngine';
import type { AppView, LitScreeningEntry, LiteratureWorkspaceState } from '../types/pv';

export function LiteratureDesk({
  onOpenCase,
  onNavigate,
}: {
  onOpenCase: (caseId: string) => void;
  onNavigate?: (v: AppView) => void;
}) {
  const {
    caseWorks,
    literature,
    saveLiterature,
    promoteLitToCase,
    isProject2Unlocked,
    project2LockReason,
  } = useWorkspace();
  const [draft, setDraft] = useState<LiteratureWorkspaceState>(literature);
  useEffect(() => {
    setDraft(literature);
  }, [literature]);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState<'all' | 'unscreened' | 'include' | 'exclude' | 'escalate'>('all');
  const [selectedId, setSelectedId] = useState(LITERATURE_ABSTRACTS[0].id);
  const [newQuery, setNewQuery] = useState('');
  const [newDb, setNewDb] = useState('PubMed (Simulated)');
  const [showAnswers, setShowAnswers] = useState(false);
  const [saving, setSaving] = useState(false);
  const [promoteNotice, setPromoteNotice] = useState('');

  const selectedAbs = useMemo(
    () => LITERATURE_ABSTRACTS.find((a) => a.id === selectedId) || LITERATURE_ABSTRACTS[0],
    [selectedId]
  );

  const getEntry = (id: string): LitScreeningEntry =>
    draft.screenings[id] || {
      abstractId: id,
      decision: 'unscreened',
      rationale: '',
      duplicateCheckDone: false,
      duplicateMatchId: '',
      extractionSummary: '',
      escalationNote: '',
    };

  const updateEntry = (id: string, patch: Partial<LitScreeningEntry>) => {
    setDraft((prev) => ({
      ...prev,
      screenings: {
        ...prev.screenings,
        [id]: { ...getEntry(id), ...patch },
      },
    }));
  };

  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return LITERATURE_ABSTRACTS.filter((a) => {
      const dec = getEntry(a.id).decision;
      if (filterStatus !== 'all' && dec !== filterStatus) return false;
      if (!q) return true;
      return (
        a.title.toLowerCase().includes(q) ||
        a.abstract.toLowerCase().includes(q) ||
        a.keywords.some((k) => k.toLowerCase().includes(q)) ||
        a.authors.toLowerCase().includes(q)
      );
    });
  }, [searchTerm, filterStatus, draft.screenings]);

  const stats = useMemo(() => {
    let screened = 0;
    let included = 0;
    let excluded = 0;
    let escalated = 0;
    let correct = 0;
    for (const a of LITERATURE_ABSTRACTS) {
      const e = draft.screenings[a.id];
      if (!e || e.decision === 'unscreened') continue;
      screened++;
      if (e.decision === 'include') included++;
      if (e.decision === 'exclude') excluded++;
      if (e.decision === 'escalate') escalated++;
      if (e.decision === a.goldDecision) correct++;
    }
    return { screened, included, excluded, escalated, correct };
  }, [draft.screenings]);

  const handleSave = async () => {
    setSaving(true);
    try {
      await saveLiterature(draft);
    } finally {
      setSaving(false);
    }
  };

  const handleAddLog = () => {
    if (!newQuery.trim()) return;
    const raw = newQuery.trim();
    const cleanTerms = (s: string) =>
      s
        .replace(/["()]/g, '')
        .split(/\s+AND\s+/i)
        .map((t) => t.trim().toLowerCase())
        .filter(Boolean);
    const notSplit = raw.split(/\s+NOT\s+/i);
    const includeBranches = notSplit[0].split(/\s+OR\s+/i);
    const excludedTerms = notSplit.slice(1).flatMap(cleanTerms);

    const hitCount = LITERATURE_ABSTRACTS.filter((a) => {
      const hay = `${a.title} ${a.abstract} ${a.keywords.join(' ')} ${a.authors}`.toLowerCase();
      if (excludedTerms.some((t) => hay.includes(t))) return false;
      return includeBranches.some((branch) => {
        const terms = cleanTerms(branch);
        return terms.length > 0 && terms.every((t) => hay.includes(t));
      });
    }).length;
    setDraft((prev) => ({
      ...prev,
      searchLogs: [
        {
          id: `LOG-${Date.now()}`,
          database: newDb,
          dateRun: new Date().toISOString().slice(0, 10),
          booleanQuery: newQuery.trim(),
          hitsCount: hitCount,
          notes: 'Learner documented search string.',
        },
        ...prev.searchLogs,
      ],
    }));
    setNewQuery('');
  };

  const handleExportCsv = () => {
    const header = 'ID,Title,Journal,Decision,DuplicateChecked,DuplicateMatch,Rationale\n';
    const rows = LITERATURE_ABSTRACTS.map((a) => {
      const e = getEntry(a.id);
      const esc = (s: string) => {
        const raw = String(s || '');
        const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
        return `"${safe.replace(/"/g, '""')}"`;
      };
      return [a.id, esc(a.title), esc(a.journal), e.decision, e.duplicateCheckDone, esc(e.duplicateMatchId), esc(e.rationale)].join(',');
    }).join('\n');
    downloadTextFile('Arzons_PV_Tool_Project2_Literature_Register.csv', header + rows, 'text/csv');
  };

  const activeEntry = getEntry(selectedAbs.id);
  const selectedIndex = LITERATURE_ABSTRACTS.findIndex((a) => a.id === selectedAbs.id);
  const linkedCaseId = selectedAbs.potentialDuplicateId;
  const linkedCaseWork = linkedCaseId ? caseWorks[linkedCaseId] : undefined;
  const linkedCaseDone = linkedCaseWork?.status === 'graded';
  const formatArticleLabel = (idx: number) =>
    `Article ${String(idx + 1).padStart(2, '0')} of ${LITERATURE_ABSTRACTS.length}`;
  const inputCls = 'w-full px-3 py-2 text-xs border border-[#2A303B] rounded-lg bg-[#0F1114] text-[#F3F6FA] placeholder-[#7A8597] focus:border-[#38BDF8] focus:outline-none';

  if (!isProject2Unlocked) {
    return (
      <div className="max-w-2xl mx-auto py-12">
        <div className="bg-[#16191F] border border-[#2A303B] rounded-2xl p-8 text-center space-y-5">
          <div className="w-12 h-12 rounded-2xl bg-[#38BDF8]/12 border border-[#38BDF8]/30 text-[#38BDF8] flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6" />
          </div>
          <div className="space-y-2">
            <p className="text-[11px] font-mono uppercase tracking-wider text-[#38BDF8]">
              Project 01 Locked · Sequential Program Gate
            </p>
            <h1 className="text-xl font-semibold text-[#F3F6FA]">
              LIT (Literature — Published Medical Article Screening)
            </h1>
            <p className="text-sm text-[#A3ADBC] leading-relaxed max-w-lg mx-auto">
              {project2LockReason}
            </p>
          </div>
          <div className="p-4 rounded-xl bg-[#0F1114] border border-[#2A303B] text-left text-xs text-[#CBD5E1] space-y-1.5">
            <p className="font-semibold text-[#F3F6FA]">What unlocks here:</p>
            <p>
              Scan <strong>{LITERATURE_ABSTRACTS.length} short published medical journal summaries</strong> to spot hidden Adverse Drug Reactions (ADR) and decide whether each article is a valid ICSR (Individual Case Safety Report), should be excluded, or escalated.
            </p>
          </div>
          <button
            type="button"
            onClick={() => (onNavigate ? onNavigate('library') : onOpenCase('PV-CASE-101'))}
            className="btn-tactile inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-[#08111A] bg-[#38BDF8] rounded-lg hover:bg-[#7DD3FC] cursor-pointer"
          >
            Go to ICSR Workbench (12-Week Task)
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-[1440px] mx-auto space-y-5">
      {/* Clean Architectural Header (No AI background photo) */}
      <div
        className="relative overflow-hidden border border-[#2A303B] rounded-2xl"
        style={{
          background:
            'radial-gradient(ellipse 65% 110% at 88% 20%, rgba(56,189,248,0.14), transparent 62%), linear-gradient(120deg, #10141A 0%, #161B23 100%)',
        }}
      >
        <div className="relative p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-mono text-[#38BDF8] mb-1">
              Project 01 · LIT (Literature Screening) · 15% Assessment Weight
            </p>
            <h1 className="text-2xl font-semibold text-[#F3F6FA]">
              Medical Article Screening ({LITERATURE_ABSTRACTS.length} Short Articles)
            </h1>
            <p className="text-xs text-[#CBD5E1] mt-1 leading-relaxed max-w-2xl">
              Literature Screening means scanning short published medical journal summaries for hidden drug side effects (ADR — Adverse Drug Reaction) and valid ICSRs (Individual Case Safety Reports).
            </p>
            <p className="text-xs text-[#38BDF8] mt-1.5 font-mono tabular-nums">
              {stats.screened} / {LITERATURE_ABSTRACTS.length} screened · {stats.included} included · {stats.excluded} excluded · {stats.escalated} escalated · {stats.screened > 0 ? `${Math.round((stats.correct / stats.screened) * 100)}% accuracy vs rubric` : 'No accuracy yet'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowAnswers((s) => !s)}
              className="btn-tactile px-3 py-2 text-xs font-medium text-[#F3F6FA] bg-[#0F1114]/90 border border-white/15 rounded-lg hover:border-[#38BDF8]/50 cursor-pointer whitespace-nowrap"
            >
              {showAnswers ? 'Hide Answer Key' : 'Check Answer Key'}
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="btn-tactile inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#F3F6FA] bg-[#0F1114]/90 border border-white/15 rounded-lg hover:border-[#38BDF8]/50 cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="btn-tactile inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#08111A] bg-[#34D399] rounded-lg hover:bg-[#6EE7B7] cursor-pointer whitespace-nowrap disabled:opacity-60"
            >
              <Save className="w-3.5 h-3.5" />
              {saving ? 'Submitting...' : stats.screened >= LITERATURE_ABSTRACTS.length ? 'Submit Project 1 (12/12)' : 'Save & Submit Progress'}
            </button>
          </div>
        </div>
      </div>

      {/* Search Strategy Log */}
      <section className="bg-[#16191F] border border-[#2A303B] rounded-xl p-5 space-y-3">
        <div>
          <h2 className="text-sm font-semibold text-[#F3F6FA]">Boolean Search Strategy Log</h2>
          <p className="text-xs text-[#94A3B8] mt-0.5 leading-relaxed">
            Audit record showing which keyword combination (using <strong className="text-[#CBD5E1]">AND / OR / NOT</strong>) you ran in simulated medical databases — <strong className="text-[#CBD5E1]">PubMed</strong> (global biomedical library), <strong className="text-[#CBD5E1]">Embase</strong> (drug &amp; pharma database), or <strong className="text-[#CBD5E1]">Indian J Pharmacol</strong> — to prove no side-effect article was missed.
          </p>
        </div>
        <div className="flex flex-col sm:flex-row gap-2">
          <select
            value={newDb}
            onChange={(e) => setNewDb(e.target.value)}
            className="sm:w-56 px-3 py-2 text-xs border border-[#2A303B] rounded-lg bg-[#0F1114] text-[#F3F6FA] focus:border-[#38BDF8] focus:outline-none"
          >
            <option value="PubMed (Simulated)">PubMed (Simulated)</option>
            <option value="Embase (Simulated)">Embase (Simulated)</option>
            <option value="Indian J Pharmacol (Simulated)">Indian J Pharmacol (Simulated)</option>
          </select>
          <input
            value={newQuery}
            onChange={(e) => setNewQuery(e.target.value)}
            placeholder='Log boolean search string, e.g., ("semaglutide" OR "linezolid") AND "case report"'
            className={`${inputCls} font-mono flex-1`}
          />
          <button
            type="button"
            onClick={handleAddLog}
            className="btn-tactile inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#F3F6FA] bg-[#1E232B] border border-[#2A303B] rounded-lg hover:border-[#38BDF8]/50 hover:text-[#38BDF8] cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Log Search
          </button>
        </div>
        <div className="divide-y divide-white/[0.06] border border-[#2A303B] bg-[#0F1114] rounded-lg">
          {draft.searchLogs.map((log) => (
            <div key={log.id} className="px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
              <div className="min-w-0">
                <span className="font-mono text-[11px] text-[#38BDF8]">{log.dateRun}</span>
                <span className="mx-2 text-[#475569]">·</span>
                <span className="font-medium text-[#F3F6FA]">{log.database}</span>
                <p className="font-mono text-[11px] text-[#A3ADBC] truncate mt-0.5">{log.booleanQuery}</p>
              </div>
              <span className="font-mono text-[11px] text-[#7A8597] tabular-nums whitespace-nowrap">{log.hitsCount} hits</span>
            </div>
          ))}
        </div>
      </section>

      {/* Split Screening Layout — Ultra-Compact Left Selector (~14%) + Wide Execution Panel (~86%) */}
      <div className="flex flex-col lg:flex-row gap-4 items-start">
        <section className="w-full lg:w-[172px] xl:w-[184px] shrink-0 bg-[#16191F] border border-[#2A303B] rounded-xl overflow-hidden">
          <div className="p-2.5 border-b border-white/[0.08] space-y-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#7A8597] absolute left-2 top-2" />
              <input
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Find..."
                className={`${inputCls} pl-7 pr-2 py-1.5 text-[11px]`}
              />
            </div>
            <div className="grid grid-cols-5 gap-0.5 p-0.5 bg-[#0F1114] border border-[#2A303B] rounded-lg">
              {([
                { id: 'all', short: 'All' },
                { id: 'unscreened', short: 'New' },
                { id: 'include', short: 'Inc' },
                { id: 'exclude', short: 'Exc' },
                { id: 'escalate', short: 'Esc' },
              ] as const).map((st) => (
                <button
                  key={st.id}
                  type="button"
                  title={st.id === 'unscreened' ? 'Not screened' : st.id}
                  onClick={() => setFilterStatus(st.id)}
                  className={`btn-tactile py-1 text-[9px] font-medium rounded-md cursor-pointer ${
                    filterStatus === st.id ? 'bg-[#38BDF8] text-[#08111A] font-semibold' : 'text-[#A3ADBC] hover:text-[#F3F6FA]'
                  }`}
                >
                  {st.short}
                </button>
              ))}
            </div>
          </div>

          <div className="divide-y divide-white/[0.06] max-h-[580px] overflow-y-auto">
            {filtered.length === 0 ? (
              <div className="p-4 text-center text-[11px] text-[#7A8597]">
                No matches.
              </div>
            ) : (
              filtered.map((abs) => {
                const entry = getEntry(abs.id);
                const selected = abs.id === selectedId;
                const articleIdx = LITERATURE_ABSTRACTS.findIndex((item) => item.id === abs.id);
                const dotColor =
                  entry.decision === 'include'
                    ? 'bg-[#34D399]'
                    : entry.decision === 'escalate'
                    ? 'bg-[#FB7185]'
                    : entry.decision === 'exclude'
                    ? 'bg-[#64748B]'
                    : 'bg-[#FBBF24]';
                return (
                  <button
                    key={abs.id}
                    type="button"
                    title={abs.title}
                    onClick={() => {
                      setSelectedId(abs.id);
                      setPromoteNotice('');
                    }}
                    className={`w-full px-2.5 py-2 text-left transition-colors cursor-pointer ${
                      selected
                        ? 'bg-[#38BDF8]/14 border-l-2 border-l-[#38BDF8]'
                        : 'hover:bg-[#1E232B]/70 border-l-2 border-l-transparent'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 text-[10px]">
                      <span className={`font-semibold inline-flex items-center gap-1.5 ${selected ? 'text-[#38BDF8]' : 'text-[#E2E8F0]'}`}>
                        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotColor}`} />
                        Art {String(articleIdx + 1).padStart(2, '0')}
                      </span>
                      <span className="text-[9px] text-[#94A3B8] capitalize truncate">
                        {entry.decision === 'unscreened' ? 'Todo' : entry.decision.slice(0, 3)}
                      </span>
                    </div>
                    <p className="text-[10px] text-[#94A3B8] truncate mt-0.5">
                      {abs.title}
                    </p>
                  </button>
                );
              })
            )}
          </div>
        </section>

        {/* Wide Right Article Reading & Execution Panel (~78% Width!) */}
        <section className="flex-1 min-w-0 w-full bg-[#16191F] border border-[#2A303B] rounded-xl p-6 space-y-5 lg:sticky lg:top-20">
          <div className="pb-3.5 border-b border-white/[0.08] flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <p className="font-mono text-[11px] text-[#38BDF8]">
                {formatArticleLabel(selectedIndex)} · {selectedAbs.database}{' '}
                <span className="text-[#7A8597]">(Ref: {selectedAbs.id})</span>
              </p>
              <h2 className="text-base font-semibold text-[#F3F6FA] leading-snug mt-1">{selectedAbs.title}</h2>
              <p className="text-[11px] text-[#7A8597] mt-1">
                {selectedAbs.authors} — {selectedAbs.journal} ({selectedAbs.month} {selectedAbs.year})
              </p>
            </div>
            <span
              className={`px-2.5 py-1 rounded-md border font-mono text-[11px] capitalize shrink-0 ${
                activeEntry.decision === 'include'
                  ? 'bg-[#10B981]/15 border-[#34D399]/40 text-[#34D399]'
                  : activeEntry.decision === 'escalate'
                  ? 'bg-[#F43F5E]/15 border-[#FB7185]/40 text-[#FB7185]'
                  : activeEntry.decision === 'exclude'
                  ? 'bg-white/[0.05] border-white/15 text-[#CBD5E1]'
                  : 'bg-[#F59E0B]/12 border-[#FBBF24]/35 text-[#FCD34D]'
              }`}
            >
              Status: {activeEntry.decision === 'unscreened' ? 'Not Screened' : activeEntry.decision}
            </span>
          </div>

          <p className="text-xs text-[#CBD5E1] leading-relaxed bg-[#0F1114] border border-[#2A303B] rounded-lg p-3.5">
            {selectedAbs.abstract}
          </p>

          <div className="space-y-3">
            <div>
              <label className="block text-[11px] font-semibold text-[#CBD5E1] mb-1.5">Screening Decision</label>
              <div className="grid grid-cols-3 gap-2">
                {(['include', 'exclude', 'escalate'] as const).map((dec) => {
                  const active = activeEntry.decision === dec;
                  return (
                    <button
                      key={dec}
                      type="button"
                      onClick={() => updateEntry(selectedAbs.id, { decision: dec })}
                      className={`btn-tactile py-2 text-xs font-semibold rounded-lg border capitalize cursor-pointer ${
                        active
                          ? dec === 'include'
                            ? 'bg-[#10B981]/20 text-[#34D399] border-[#34D399]/60'
                            : dec === 'escalate'
                            ? 'bg-[#F43F5E]/20 text-[#FB7185] border-[#FB7185]/60'
                            : 'bg-[#38BDF8]/20 text-[#38BDF8] border-[#38BDF8]/60'
                          : 'bg-[#0F1114] text-[#A3ADBC] border-[#2A303B] hover:border-white/25'
                      }`}
                    >
                      {dec}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[#CBD5E1] mb-1">Inclusion / Exclusion Rationale</label>
              <textarea
                rows={2}
                value={activeEntry.rationale}
                onChange={(e) => updateEntry(selectedAbs.id, { rationale: e.target.value })}
                placeholder="Cite minimum ICSR criteria, animal/in vitro exclusion, or fatal escalation reason..."
                className={inputCls}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="flex items-center gap-2 text-xs text-[#CBD5E1] cursor-pointer">
                <input
                  type="checkbox"
                  checked={activeEntry.duplicateCheckDone}
                  onChange={(e) => updateEntry(selectedAbs.id, { duplicateCheckDone: e.target.checked })}
                  className="accent-[#38BDF8]"
                />
                Duplicate check done
              </label>
              <input
                value={activeEntry.duplicateMatchId}
                onChange={(e) => updateEntry(selectedAbs.id, { duplicateMatchId: e.target.value })}
                placeholder="Potential dup ID (e.g. PV-CASE-101)"
                className={`${inputCls} font-mono`}
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[#CBD5E1] mb-1">Extraction / Escalation Notes</label>
              <textarea
                rows={2}
                value={activeEntry.extractionSummary}
                onChange={(e) => updateEntry(selectedAbs.id, { extractionSummary: e.target.value })}
                placeholder="Record patient age/sex, suspect drug, adverse event, and outcome..."
                className={inputCls}
              />
            </div>

            {/* Smart Stage 1 Cross-Link Notice (handles skipped optional cases cleanly!) */}
            {linkedCaseId && (
              <div className="p-3 rounded-lg bg-[#0F1114] border border-[#38BDF8]/30 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <p className="text-[#CBD5E1] leading-relaxed">
                  {linkedCaseDone ? (
                    <>
                      Matches Stage 1 case <strong className="text-[#34D399]">{linkedCaseId}</strong> (you already completed this case — verify if this article is a duplicate).
                    </>
                  ) : (
                    <>
                      This article matches optional Stage 1 case <strong className="text-[#FBBF24]">{linkedCaseId}</strong>, which you haven&apos;t graded yet. You can still screen it here or open that case to compare first.
                    </>
                  )}
                </p>
                <button
                  type="button"
                  onClick={() => onOpenCase(linkedCaseId)}
                  className="btn-tactile px-3 py-1.5 rounded-lg bg-[#16191F] border border-[#38BDF8]/40 text-[#38BDF8] font-semibold hover:bg-[#38BDF8]/12 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Open {linkedCaseId}
                </button>
              </div>
            )}

            {(activeEntry.decision === 'include' || activeEntry.decision === 'escalate') && (
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={async () => {
                    await promoteLitToCase(
                      selectedAbs.id,
                      selectedAbs.title,
                      selectedAbs.abstract,
                      selectedAbs.extractedDrug,
                      selectedAbs.extractedEvent
                    );
                    if (linkedCaseId) {
                      onOpenCase(linkedCaseId);
                    } else {
                      setPromoteNotice(
                        `Saved ${selectedAbs.id} (${selectedAbs.extractedDrug || 'candidate safety report'}) to your intake note queue without jumping into an unrelated case.`
                      );
                    }
                  }}
                  className="btn-tactile w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-[#08111A] bg-[#38BDF8] rounded-lg hover:bg-[#7DD3FC] cursor-pointer"
                >
                  {linkedCaseId
                    ? `Compare & Promote Against ${linkedCaseId}`
                    : 'Save Safety Candidate Note'}
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
                {promoteNotice && (
                  <p className="text-xs text-[#34D399] bg-[#10B981]/10 border border-[#34D399]/30 rounded-lg px-3 py-2">
                    {promoteNotice}
                  </p>
                )}
              </div>
            )}

            {/* Explicit Save & Submit Row inside the Article Workspace */}
            <div className="pt-3 border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-2.5">
              <button
                type="button"
                onClick={handleSave}
                disabled={saving}
                className="btn-tactile flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-[#08111A] bg-[#34D399] rounded-lg hover:bg-[#6EE7B7] cursor-pointer disabled:opacity-60"
              >
                <CheckCircle2 className="w-4 h-4" />
                {saving
                  ? 'Submitting...'
                  : stats.screened >= LITERATURE_ABSTRACTS.length
                  ? 'Save & Submit All 12 Articles'
                  : `Save & Submit Article ${String(selectedIndex + 1).padStart(2, '0')}`}
              </button>
              {selectedIndex < LITERATURE_ABSTRACTS.length - 1 && (
                <button
                  type="button"
                  onClick={() => setSelectedId(LITERATURE_ABSTRACTS[selectedIndex + 1].id)}
                  className="btn-tactile inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-[#F3F6FA] bg-[#0F1114] border border-[#2A303B] rounded-lg hover:border-[#38BDF8]/55 cursor-pointer whitespace-nowrap"
                >
                  Next Article
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {showAnswers && (
              <div className="p-3.5 bg-[#0F1114] border border-[#34D399]/30 rounded-lg text-xs space-y-1">
                <p className="font-semibold text-[#F3F6FA] flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#34D399]" />
                  Rubric Decision: <span className="capitalize text-[#38BDF8]">{selectedAbs.goldDecision}</span>
                </p>
                <p className="text-[#A3ADBC] leading-relaxed">{selectedAbs.goldReason}</p>
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Findings Summary */}
      <section className="bg-[#16191F] border border-[#2A303B] rounded-xl p-5 space-y-2">
        <label className="text-sm font-semibold text-[#F3F6FA] block">Project 1 Summary of Findings</label>
        <textarea
          rows={3}
          value={draft.findingsSummary}
          onChange={(e) => setDraft((prev) => ({ ...prev, findingsSummary: e.target.value }))}
          placeholder="Summarize total records screened, valid ICSRs identified, duplicate/escalation items, and handover recommendation..."
          className={inputCls}
        />
      </section>

      {/* Project 1 Deliverables Checklist */}
      <details className="bg-[#16191F] border border-[#2A303B] rounded-xl p-4">
        <summary className="text-xs font-semibold text-[#F3F6FA] cursor-pointer flex items-center justify-between gap-3">
          <span>Project 1 Deliverables Checklist ({PROJECT_DELIVERABLES.project2.length} brochure requirements)</span>
          <span className="text-[11px] font-normal text-[#7A8597]">Click to expand</span>
        </summary>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 mt-4 pt-3 border-t border-white/[0.08]">
          {PROJECT_DELIVERABLES.project2.map((item, i) => (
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
