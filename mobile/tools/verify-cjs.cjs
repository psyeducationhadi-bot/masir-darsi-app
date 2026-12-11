const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

console.log('========================================================');
console.log('🚀 MASIR BALINI PRO - AUTOMATED VERIFICATION TEST SUITE');
console.log('========================================================\n');

// 1. Verify Vazirmatn font assets
console.log('[TEST 1] Vazirmatn Persian Font Typography Assets:');
const fontsDir = path.resolve(__dirname, '../assets/fonts');
assert(fs.existsSync(fontsDir), 'Fonts directory must exist');
const fontFiles = [
  'Vazirmatn-Regular.ttf',
  'Vazirmatn-Medium.ttf',
  'Vazirmatn-SemiBold.ttf',
  'Vazirmatn-Bold.ttf',
];
for (const f of fontFiles) {
  const p = path.join(fontsDir, f);
  assert(fs.existsSync(p), `Font ${f} must exist`);
  const stat = fs.statSync(p);
  assert(stat.size > 100000, `Font ${f} must be valid size (>100KB), got ${stat.size}`);
  console.log(`  ✓ Found ${f} (${(stat.size / 1024).toFixed(1)} KB)`);
}

// 2. Test Format & Plan Functions
console.log('\n[TEST 2] Target Exam & Floating Pace Calculation (including edge cases):');
const { addDays, daysBetweenIso } = require('../dist-cjs/src/lib/format');
const { buildPlan, calculateFloatingPace } = require('../dist-cjs/src/lib/plan');

const today = '2026-11-24';
const esfandExamIso = '2027-02-26';
const shahrivarExamIso = '2027-08-27';

const paceEsfand = calculateFloatingPace(esfandExamIso, today, 10);
assert(paceEsfand.daysLeftToExam === daysBetweenIso(today, esfandExamIso), 'Exam days left calculation must match');
assert(paceEsfand.remainingPlanDays === 101 - 10, 'Remaining plan days must reflect study days');
assert(paceEsfand.recommendedDailyMinutes >= 240, 'Recommended daily minutes must be >= 240');
console.log(`  ✓ Esfand exam: ${paceEsfand.daysLeftToExam} days remaining, pace status: ${paceEsfand.status}, recommended daily: ${paceEsfand.recommendedDailyMinutes} mins`);

const paceShahrivar = calculateFloatingPace(shahrivarExamIso, today, 10);
assert(paceShahrivar.daysLeftToExam > paceEsfand.daysLeftToExam, 'Shahrivar must be farther than Esfand');
assert(paceShahrivar.status === 'comfortable', 'Shahrivar should be comfortable status');
console.log(`  ✓ Shahrivar exam: ${paceShahrivar.daysLeftToExam} days remaining, pace status: ${paceShahrivar.status}`);

// Edge case: Past exam
const pastExamIso = '2026-11-01';
const pacePast = calculateFloatingPace(pastExamIso, today, 10);
assert.strictEqual(pacePast.daysLeftToExam, 0, 'Past exam must report 0 days left');
assert.strictEqual(pacePast.status, 'past', 'Past exam must have status "past"');
console.log(`  ✓ Past exam: 0 days left, status: "${pacePast.status}", message: "${pacePast.message}"`);

// Edge case: Exam today
const paceToday = calculateFloatingPace(today, today, 10);
assert.strictEqual(paceToday.daysLeftToExam, 0, 'Today exam must report 0 days left');
assert.strictEqual(paceToday.status, 'exam_day', 'Today exam must have status "exam_day"');
console.log(`  ✓ Today exam: 0 days left, status: "${paceToday.status}"`);

// 3. Test Custom Plan Overrides (Study Plan Customization)
console.log('\n[TEST 3] Study Plan Customization (Custom Day Tasks):');
const basePlan = buildPlan('2026-11-21');
assert(basePlan.length === 114, 'Base plan must have 114 days');

const customDay1Parts = [
  {
    task: 1,
    slot: 'c',
    kind: 'study',
    course: 'روان‌شناسی بالینی',
    topic: 'فصل اختصاصی سفارشی',
    detail: '',
    title: 'فصل اختصاصی سفارشی — بالینی',
    duration: 90,
    isCustom: true,
  },
  {
    task: 2,
    slot: 'c',
    kind: 'practice',
    course: 'روان‌شناسی بالینی',
    topic: 'تست جامع ۹۹',
    detail: '',
    title: 'تست جامع ۹۹',
    duration: 60,
    isCustom: true,
  },
];

const customizedPlan = buildPlan('2026-11-21', { '1': customDay1Parts });
assert.strictEqual(customizedPlan[0].parts.length, 2, 'Customized day 1 must have exactly 2 parts');
assert.strictEqual(customizedPlan[0].plannedMinutes, 150, 'Planned minutes must reflect custom total 150');
assert.strictEqual(customizedPlan[1].parts.length, basePlan[1].parts.length, 'Day 2 must remain untouched');
console.log(`  ✓ Successfully customized day 1 to 2 parts (total ${customizedPlan[0].plannedMinutes} mins) without affecting day 2`);

// 4. Test Review Crisis Management & Repeated Smoothing
console.log('\n[TEST 4] Review Crisis Management & Repeated Smoothing Stability:');
const { calculateCrisisStats, generateCrisisSmoothingPlan } = require('../dist-cjs/src/lib/crisis-management');
const { buildReviewEvents } = require('../dist-cjs/src/lib/reviews');

const mockStudyLogs = [{
  id: 's1',
  dayId: 1,
  task: 1,
  course: 'روان‌شناسی بالینی',
  durationMinutes: 90,
  pages: 10,
  tests: 20,
  reviews: 0,
  focus: 4,
  energy: 4,
  mood: 4,
  understanding: 8,
  note: '',
  createdAt: '2026-11-01T10:00:00Z',
  studiedIso: '2026-11-01',
}];

// Step 1 review due on 2026-11-02. On 2026-11-12 it is 10 days overdue.
const initialEvents = buildReviewEvents(basePlan, mockStudyLogs, [], '2026-11-12');
const overdueEvent = initialEvents.find(e => e.status === 'overdue');
assert(overdueEvent, 'Must find an overdue review event');
assert.strictEqual(overdueEvent.rawDueIso, '2026-11-02', 'rawDueIso must be preserved as base date');

// Apply smoothing on 2026-11-12
const offsets1 = generateCrisisSmoothingPlan(initialEvents, '2026-11-12', 3);
const eventsAfterSmoothing = buildReviewEvents(basePlan, mockStudyLogs, [], '2026-11-12', offsets1);
const smoothedEvent1 = eventsAfterSmoothing.find(e => e.key === overdueEvent.key);
assert.strictEqual(smoothedEvent1.dueIso, '2026-11-12', 'Smoothed review must land on today');
assert.strictEqual(smoothedEvent1.status, 'due', 'Status must be due');

// Re-apply smoothing on next day 2026-11-13 (verifying bug fix: NO regression to past!)
const eventsDay13 = buildReviewEvents(basePlan, mockStudyLogs, [], '2026-11-13', offsets1);
const offsets2 = generateCrisisSmoothingPlan(eventsDay13, '2026-11-13', 3);
const eventsAfterSmoothing2 = buildReviewEvents(basePlan, mockStudyLogs, [], '2026-11-13', offsets2);
const reSmoothedEvent = eventsAfterSmoothing2.find(e => e.key === overdueEvent.key);
assert.strictEqual(reSmoothedEvent.dueIso, '2026-11-13', 'Re-smoothed review must land on Day 13, not past dates!');
assert.strictEqual(reSmoothedEvent.status, 'due', 'Re-smoothed event must not regress to overdue');
console.log(`  ✓ Repeated crisis smoothing successfully shifted review to ${reSmoothedEvent.dueIso} with no past-date regression`);

// 5. Test Study Speed / Pace Matrix
console.log('\n[TEST 5] Study Speed Matrix & Normative Benchmarks:');
const { calculatePaceMatrix } = require('../dist-cjs/src/lib/pace-matrix');

const mockLogs = [
  {
    id: 's1',
    dayId: 1,
    task: 1,
    course: 'روان‌شناسی بالینی',
    durationMinutes: 120,
    pages: 22,
    tests: 40,
    reviews: 0,
    focus: 4,
    energy: 4,
    mood: 4,
    understanding: 9,
    note: '',
    createdAt: '2026-11-24T10:00:00Z',
    studiedIso: '2026-11-24',
    studyType: 'reading',
    efficiency: 88,
  },
  {
    id: 's2',
    dayId: 1,
    task: 2,
    course: 'آمار',
    durationMinutes: 90,
    pages: 12,
    tests: 25,
    reviews: 0,
    focus: 5,
    energy: 5,
    mood: 4,
    understanding: 8,
    note: '',
    createdAt: '2026-11-24T14:00:00Z',
    studiedIso: '2026-11-24',
    studyType: 'testing',
    efficiency: 92,
  },
];

const paceMatrix = calculatePaceMatrix(mockLogs);
assert(paceMatrix.overallReadingPace > 0, 'Overall reading pace must be calculated');
assert(paceMatrix.overallTestPace > 0, 'Overall testing pace must be calculated');
const clinicalPace = paceMatrix.subjects.find((s) => s.courseName === 'روان‌شناسی بالینی');
assert(clinicalPace !== undefined, 'Clinical psychology pace must be in matrix');
assert.strictEqual(clinicalPace.readingPacePerHour, 11, '22 pages in 2 hours = 11 pages/hour');
assert.strictEqual(clinicalPace.testPacePerHour, 20, '40 tests in 2 hours = 20 tests/hour');
console.log(`  ✓ Clinical reading pace: ${clinicalPace.readingPacePerHour} pages/hr (Benchmark: ${clinicalPace.benchmarkPagesPerHour.min}-${clinicalPace.benchmarkPagesPerHour.max}) -> Status: "${clinicalPace.statusText}"`);

// 6. Test Major vs Minor Clinical Subjects Balance Analysis
console.log('\n[TEST 6] Major vs Minor Clinical Subjects Balance Analysis:');
const { analyzeMajorMinorBalance } = require('../dist-cjs/src/lib/balance-analysis');

const balanceRes = analyzeMajorMinorBalance(mockLogs);
assert.strictEqual(balanceRes.majorMinutes, 120, 'Clinical 120m is Major');
assert.strictEqual(balanceRes.minorMinutes, 90, 'Statistics 90m is Minor');
assert.strictEqual(balanceRes.totalMinutes, 210, 'Total minutes must be 210');
assert.strictEqual(balanceRes.majorPercentage, Math.round((120 / 210) * 100), 'Major percentage matches');
console.log(`  ✓ Major share: ${balanceRes.majorPercentage}% (Target: ${balanceRes.targetMajorPercentage}%), Minor share: ${balanceRes.minorPercentage}% (Target: ${balanceRes.targetMinorPercentage}%)`);
console.log(`  ✓ Health status: "${balanceRes.headline}"`);

// 7. Test Home Screen Widget Snapshot
console.log('\n[TEST 7] Home Screen Widget Snapshot Generation:');
const { buildWidgetSnapshot } = require('../dist-cjs/src/lib/widget-service');

const mockState = {
  version: 5,
  settings: {
    name: 'تست کننده',
    theme: 'system',
    notifications: true,
    reviewReminder: true,
    notificationTime: '08:30',
    eveningReminder: true,
    weeklyGoalMinutes: 2340,
    planStartIso: '2026-11-21',
    targetExamId: 'exam-esfand',
    floatingPaceEnabled: true,
  },
  dayStatus: { '1': 'انجام‌شده' },
  studyLogs: mockLogs,
  reviewLogs: [],
  testErrors: [],
  dailyHabits: {},
  examTargets: [
    {
      id: 'exam-esfand',
      title: 'کنکور کارشناسی ارشد ۱۴۰۵ (اسفند)',
      dateIso: '2027-02-26',
      persianDate: 'جمعه ۷ اسفند ۱۴۰۵',
      isPrimary: true,
    },
  ],
  customPlanParts: {},
  reviewCrisisOffsets: {},
  majorCourseIds: ['روان‌شناسی بالینی', 'آسیب‌شناسی روانی', 'روان‌شناسی رشد'],
  dayDutyMode: {},
  mockExams: [],
  flashcards: [],
  focusSessions: [],
};

const widgetSnap = buildWidgetSnapshot(mockState, basePlan, 2, 1);
assert.strictEqual(widgetSnap.activeExamTitle, 'کنکور کارشناسی ارشد ۱۴۰۵ (اسفند)');
assert(widgetSnap.activeExamDaysLeft > 0, 'Exam days left in widget must be > 0');
assert.strictEqual(widgetSnap.pendingReviewsCount, 2, 'Pending reviews must match');
assert.strictEqual(widgetSnap.missedPartsCount, 1, 'Missed parts count must match');
console.log(`  ✓ Snapshot generated for widget: ${widgetSnap.activeExamTitle} (${widgetSnap.activeExamDaysLeft} days left, ${widgetSnap.todayProgressPercent}% done today)`);

// 8. Test Streak Freeze, Burnout Risk & Offline Copilot Insights
console.log('\n[TEST 8] Duty Streak Freeze, Burnout Early Warning & Offline Copilot:');
const { calculateStudyStreak, analyzeBurnoutRisk, generateOfflineCopilotAdvice } = require('../dist-cjs/src/lib/clinical-insights');
const streakRes = calculateStudyStreak(
  [
    { ...mockLogs[0], studiedIso: '2026-11-22' },
    { ...mockLogs[0], id: 's3', studiedIso: '2026-11-24' },
  ],
  { '2026-11-23': 'on_call' },
  '2026-11-24',
);
assert.strictEqual(streakRes.currentStreak, 2, 'Streak must stay unbroken across on_call duty day (2 study days)');
assert.strictEqual(streakRes.frozenDaysCount, 1, 'Must record 1 frozen duty day');

const burnoutLogs = [
  { ...mockLogs[0], id: 'b1', studiedIso: '2026-11-22', energy: 2, mood: 2, focus: 2 },
  { ...mockLogs[0], id: 'b2', studiedIso: '2026-11-23', energy: 1, mood: 2, focus: 2 },
  { ...mockLogs[0], id: 'b3', studiedIso: '2026-11-24', energy: 2, mood: 2, focus: 2 },
];
const burnoutRes = analyzeBurnoutRisk(burnoutLogs, '2026-11-24');
assert.strictEqual(burnoutRes.level, 'burnout_risk', 'Low energy+mood+focus across 3 days must trigger burnout_risk');

const copilotRes = generateOfflineCopilotAdvice(mockState, basePlan, '2026-11-24', 3, 2);
assert(copilotRes.length >= 3, 'Offline copilot must produce structured clinical insights');
console.log(`  ✓ Streak freeze intact (${streakRes.currentStreak} days, ${streakRes.frozenDaysCount} duty freeze), Burnout detected: "${burnoutRes.level}", Copilot insights: ${copilotRes.length}`);

// 9. Test Builtin Flashcards & Rest-Day Missed Exemption
console.log('\n[TEST 9] High-Yield Flashcards Seed & Rest-Day Missed Exemption:');
const { buildBuiltinFlashcards } = require('../dist-cjs/src/data/flashcards-seed');
const { getMissedParts } = require('../dist-cjs/src/lib/missed');
const cards = buildBuiltinFlashcards('2026-11-24');
assert(cards.length >= 12, 'Must seed at least 12 clinical psychology flashcards');
const missedNormal = getMissedParts(basePlan, [], '2026-11-22');
const missedWithRest = getMissedParts(basePlan, [], '2026-11-22', { '2026-11-21': 'rest' });
assert(missedWithRest.length < missedNormal.length, 'Rest day must exempt unlogged parts from missed backlog');
console.log(`  ✓ Seeded ${cards.length} flashcards; Rest day exemption reduced missed backlog from ${missedNormal.length} -> ${missedWithRest.length}`);

console.log('\n========================================================');
console.log('🎉 ALL 9 TEST SUITES PASSED FLAWLESSLY WITH 100% SUCCESS');
console.log('========================================================');
