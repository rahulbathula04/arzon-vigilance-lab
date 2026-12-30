import assert from 'node:assert/strict';
import test from 'node:test';
import { SYNTHETIC_CASES } from '../data/cases.ts';
import { SIMULATED_MEDDRA, SIMULATED_WHODRUG } from '../data/dictionaries.ts';
import { LITERATURE_ABSTRACTS } from '../data/literatureAndQuiz.ts';
import { QUIZ_QUESTION_BANK } from '../data/quizBank.ts';
import type { CaseWorkRecord } from '../types/pv.ts';
import {
  addDays,
  calculateDisproportionality,
  computeNaranjoScore,
  computeWeekUnlockStatus,
  createBlankIcsrPayload,
  generateE2bR3TrainingXml,
  gradeIcsrSubmission,
  safeSerializeJson,
} from './pvEngine.ts';
import { buildShuffledExam, EXAM_QUESTION_COUNT } from './quizEngine.ts';

test('SYNTHETIC_CASES has 33 unique cases spanning Weeks 1-12', () => {
  assert.equal(SYNTHETIC_CASES.length, 33);
  const ids = new Set(SYNTHETIC_CASES.map((c) => c.id));
  assert.equal(ids.size, 33);
  for (let w = 1; w <= 12; w++) {
    assert.ok(SYNTHETIC_CASES.filter((c) => c.weekNumber === w).length >= 1, `Missing cases for Week ${w}`);
  }
});

test('All valid cases reference existing MedDRA and WHODrug entries and pass gold grading', () => {
  for (const c of SYNTHETIC_CASES) {
    const p = createBlankIcsrPayload(c);
    p.hasPatient = c.gold.hasPatient;
    p.hasReporter = c.gold.hasReporter;
    p.hasProduct = c.gold.hasProduct;
    p.hasEvent = c.gold.hasEvent;
    p.isValidIcsr = c.gold.isValidIcsr ? 'yes' : 'no';

    if (!c.gold.isValidIcsr) {
      p.dayZero = '';
      p.followUpNeeded = 'yes';
      p.followUpQuestions = 'Please provide patient initials, reporter contact, and exact product name.';
    } else {
      assert.ok(
        SIMULATED_MEDDRA.some((m) => m.code === c.gold.primaryPtCode || m.pt.toLowerCase() === c.gold.primaryPtTerm.toLowerCase()),
        `Missing MedDRA for ${c.id}`
      );
      const needle = c.gold.suspectActive.split('/')[0].trim().toLowerCase();
      assert.ok(
        SIMULATED_WHODRUG.some((d) => d.activeIngredient.toLowerCase().includes(needle) || d.tradeName.toLowerCase().includes(needle)),
        `Missing WHODrug for ${c.id}`
      );

      p.dayZero = c.gold.dayZero;
      p.duplicateReviewed = true;
      p.isDuplicate = c.gold.isDuplicate ? 'yes' : 'no';
      p.duplicateOfId = c.gold.duplicateOfId || '';
      p.patientAge = c.gold.patientAge;
      p.patientSex = c.gold.patientSex;
      p.suspectActiveIngredient = c.gold.suspectActive;
      p.drugStartDate = c.gold.drugStartDate;
      p.eventOnsetDate = c.gold.eventOnsetDate;
      p.meddraPt = c.gold.primaryPtTerm;
      p.meddraPtCode = c.gold.primaryPtCode;
      p.isSerious = c.gold.isSerious ? 'yes' : 'no';
      p.seriousnessCriteria = [...c.gold.seriousnessCriteria];
      p.expectedness = c.gold.expectedness;
      p.reportingTimelineDays = String(c.gold.reportingTimelineDays) as typeof p.reportingTimelineDays;
      p.whoUmc = c.gold.whoUmc;

      const target = Math.round((c.gold.naranjoExpectedRange[0] + c.gold.naranjoExpectedRange[1]) / 2);
      p.naranjoAnswers = { q1: 'yes', q2: 'yes', q3: 'yes', q4: 'dk', q5: 'no', q6: 'dk', q7: 'dk', q8: 'dk', q9: 'dk', q10: 'yes' };
      const nar = computeNaranjoScore(p.naranjoAnswers);
      if (nar.total < c.gold.naranjoExpectedRange[0] || nar.total > c.gold.naranjoExpectedRange[1]) {
        p.naranjoAnswers = { q1: 'dk', q2: 'dk', q3: 'dk', q4: 'dk', q5: 'dk', q6: 'dk', q7: 'dk', q8: 'dk', q9: 'dk', q10: 'dk' };
        if (target >= 1) p.naranjoAnswers.q1 = 'yes';
        if (target >= 3) p.naranjoAnswers.q2 = 'yes';
        if (target >= 5) p.naranjoAnswers.q5 = 'no';
        if (target >= 6) p.naranjoAnswers.q3 = 'yes';
        if (target >= 7) p.naranjoAnswers.q10 = 'yes';
        if (target >= 9) p.naranjoAnswers.q4 = 'yes';
      }
      p.narrative = `${c.gold.narrativeKeywords.join(' ')} `.padEnd(140, 'clinical detail ');
      p.qcChecklist = p.qcChecklist.map((q) => ({ ...q, checked: true }));
    }

    const res = gradeIcsrSubmission(c, p);
    assert.ok(res.accuracyScore >= 90, `${c.id} accuracy ${res.accuracyScore} < 90`);
    assert.equal(res.criticalErrors.length, 0, `${c.id} had critical errors`);
  }
});

test('QUIZ_QUESTION_BANK and buildShuffledExam are valid and deterministic', () => {
  assert.equal(QUIZ_QUESTION_BANK.length, 360);
  const ids = new Set(QUIZ_QUESTION_BANK.map((q) => q.id));
  assert.equal(ids.size, 360);
  for (const q of QUIZ_QUESTION_BANK) {
    assert.ok(q.options.length >= 4);
    assert.ok(q.correctIndex >= 0 && q.correctIndex < q.options.length);
  }
  const e1 = buildShuffledExam(QUIZ_QUESTION_BANK, 'u1::1::100', EXAM_QUESTION_COUNT);
  const e2 = buildShuffledExam(QUIZ_QUESTION_BANK, 'u1::1::100', EXAM_QUESTION_COUNT);
  assert.equal(e1.length, 25);
  assert.deepEqual(e1, e2);
});

test('LITERATURE_ABSTRACTS has 12 unique articles', () => {
  assert.equal(LITERATURE_ABSTRACTS.length, 12);
  assert.equal(new Set(LITERATURE_ABSTRACTS.map((a) => a.id)).size, 12);
});

test('computeWeekUnlockStatus enforces sequential gating and admin override', () => {
  const init = computeWeekUnlockStatus({}, SYNTHETIC_CASES, false);
  assert.equal(init.unlockedWeek, 1);
  assert.equal(init.weekProgress[2].unlocked, false);

  const w1Pass: Record<string, CaseWorkRecord> = {};
  for (const c of SYNTHETIC_CASES.filter((x) => x.weekNumber === 1).slice(0, 2)) {
    w1Pass[c.id] = {
      caseId: c.id,
      ownerId: 'u1',
      status: 'graded',
      isFinalExam: false,
      accuracyScore: 60,
      criticalErrorCount: 0,
      payload: createBlankIcsrPayload(c),
    };
  }
  const afterW1 = computeWeekUnlockStatus(w1Pass, SYNTHETIC_CASES, false);
  assert.equal(afterW1.unlockedWeek, 2);
  assert.equal(afterW1.weekProgress[2].unlocked, true);
  assert.equal(afterW1.weekProgress[3].unlocked, false);

  const withOverride = computeWeekUnlockStatus({}, SYNTHETIC_CASES, false, 6);
  assert.equal(withOverride.unlockedWeek, 6);
  assert.equal(withOverride.weekProgress[6].unlocked, true);
});

test('calculateDisproportionality, generateE2bR3TrainingXml, and addDays handle edge cases', () => {
  const z = calculateDisproportionality(0, 0, 0, 0);
  assert.ok(Number.isFinite(z.prr) && Number.isFinite(z.ror) && Number.isFinite(z.chiSquare));
  assert.equal(z.isStatisticalSignal, false);

  const sig = calculateDisproportionality(12, 80, 10, 900);
  assert.equal(sig.isStatisticalSignal, true);

  const c = SYNTHETIC_CASES[0];
  const p = createBlankIcsrPayload(c);
  p.narrative = '<script>alert("xss")</script> & "test"';
  const xml = generateE2bR3TrainingXml(c, p);
  assert.ok(!xml.includes('<script>'));
  assert.ok(xml.includes('&lt;script&gt;'));

  assert.equal(addDays('2026-12-01', 15), '2026-12-16');
  assert.equal(addDays('', 15), '—');
});

test('safeSerializeJson serializes valid payloads and rejects oversized payloads instead of corrupting JSON', () => {
  const ok = safeSerializeJson({ a: 1, b: 'hello' }, 100);
  assert.deepEqual(JSON.parse(ok), { a: 1, b: 'hello' });
  assert.throws(() => safeSerializeJson({ big: 'x'.repeat(200) }, 100), /storage limit/);
});

test('Blank untouched ICSR submissions never pass the 60% unlock threshold on any case', () => {
  for (const c of SYNTHETIC_CASES) {
    const res = gradeIcsrSubmission(c, createBlankIcsrPayload(c));
    assert.ok(res.accuracyScore < 60, `${c.id} blank payload scored ${res.accuracyScore}%`);
    assert.ok(res.criticalErrors.length >= 1, `${c.id} blank payload had 0 critical errors`);
  }
});
