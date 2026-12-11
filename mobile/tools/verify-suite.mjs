import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

console.log('========================================================');
console.log('🚀 MASIR BALINI PRO - AUTOMATED VERIFICATION TEST SUITE (ESM)');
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
import formatMod from '../dist-cjs/src/lib/format.js';
import planMod from '../dist-cjs/src/lib/plan.js';
const { addDays, daysBetweenIso } = formatMod;
const { buildPlan, calculateFloatingPace } = planMod;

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
console.log(`  ✓ Past exam: 0 days left, status: "${pacePast.status}"`);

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

// 4. Test Review Crisis Management & Backlog Smoothing
console.log('\n[TEST 4] Review Crisis Management & Backlog Smoothing Stability:');
import crisisMod from '../dist-cjs/src/lib/crisis-management.js';
import reviewsMod from '../dist-cjs/src/lib/reviews.js';
const { calculateCrisisStats, generateCrisisSmoothingPlan } = crisisMod;
const { buildReviewEvents } = reviewsMod;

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

const initialEvents = buildReviewEvents(basePlan, mockStudyLogs, [], '2026-11-12');
const overdueEvent = initialEvents.find(e => e.status === 'overdue');
assert(overdueEvent, 'Must find an overdue review event');
assert.strictEqual(overdueEvent.rawDueIso, '2026-11-02', 'rawDueIso must be preserved as base date');

const offsets1 = generateCrisisSmoothingPlan(initialEvents, '2026-11-12', 3);
const eventsAfterSmoothing = buildReviewEvents(basePlan, mockStudyLogs, [], '2026-11-12', offsets1);
const smoothedEvent1 = eventsAfterSmoothing.find(e => e.key === overdueEvent.key);
assert.strictEqual(smoothedEvent1.dueIso, '2026-11-12', 'Smoothed review must land on today');

// Re-apply smoothing on next day 2026-11-13 (verifying bug fix: NO regression to past!)
const eventsDay13 = buildReviewEvents(basePlan, mockStudyLogs, [], '2026-11-13', offsets1);
const offsets2 = generateCrisisSmoothingPlan(eventsDay13, '2026-11-13', 3);
const eventsAfterSmoothing2 = buildReviewEvents(basePlan, mockStudyLogs, [], '2026-11-13', offsets2);
const reSmoothedEvent = eventsAfterSmoothing2.find(e => e.key === overdueEvent.key);
assert.strictEqual(reSmoothedEvent.dueIso, '2026-11-13', 'Re-smoothed review must land on Day 13, not past dates!');
console.log(`  ✓ Repeated crisis smoothing successfully shifted review to ${reSmoothedEvent.dueIso} with no past-date regression`);

// 5. Test Study Speed / Pace Matrix
console.log('\n[TEST 5] Study Speed Matrix & Normative Benchmarks:');
import paceMod from '../dist-cjs/src/lib/pace-matrix.js';
const { calculatePaceMatrix } = paceMod;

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
console.log(`  ✓ Clinical reading pace: ${clinicalPace.readingPacePerHour} pages/hr -> Status: "${clinicalPace.statusText}"`);

// 6. Test Major vs Minor Clinical Subjects Balance Analysis
console.log('\n[TEST 6] Major vs Minor Clinical Subjects Balance Analysis:');
import balanceMod from '../dist-cjs/src/lib/balance-analysis.js';
const { analyzeMajorMinorBalance } = balanceMod;

const balanceRes = analyzeMajorMinorBalance(mockLogs);
assert.strictEqual(balanceRes.majorMinutes, 120, 'Clinical 120m is Major');
assert.strictEqual(balanceRes.minorMinutes, 90, 'Statistics 90m is Minor');
assert.strictEqual(balanceRes.totalMinutes, 210, 'Total minutes must be 210');
assert.strictEqual(balanceRes.majorPercentage, Math.round((120 / 210) * 100), 'Major percentage matches');
console.log(`  ✓ Major share: ${balanceRes.majorPercentage}% (Target: ${balanceRes.targetMajorPercentage}%), Minor share: ${balanceRes.minorPercentage}% (Target: ${balanceRes.targetMinorPercentage}%)`);

// 7. Test Home Screen Widget Snapshot
console.log('\n[TEST 7] Home Screen Widget Snapshot Generation:');
import widgetMod from '../dist-cjs/src/lib/widget-service.js';
const { buildWidgetSnapshot } = widgetMod;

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
};

const widgetSnap = buildWidgetSnapshot(mockState, basePlan, 2, 1);
assert.strictEqual(widgetSnap.activeExamTitle, 'کنکور کارشناسی ارشد ۱۴۰۵ (اسفند)');
assert(widgetSnap.activeExamDaysLeft > 0, 'Exam days left in widget must be > 0');
assert.strictEqual(widgetSnap.pendingReviewsCount, 2, 'Pending reviews must match');
assert.strictEqual(widgetSnap.missedPartsCount, 1, 'Missed parts count must match');
console.log(`  ✓ Snapshot generated for widget: ${widgetSnap.activeExamTitle} (${widgetSnap.activeExamDaysLeft} days left)`);

console.log('\n========================================================');
console.log('🎉 ALL 7 TEST SUITES PASSED FLAWLESSLY WITH 100% SUCCESS');
console.log('========================================================');
