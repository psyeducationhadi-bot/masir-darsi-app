# Application Architecture Reference

## 1. Navigation & Screens (`src/src/app/`)
- **Root Layout (`_layout.tsx`)**: Loads `Vazirmatn` fonts, enables RTL (`I18nManager.allowRTL(true)`), handles optional biometric lock (`expo-local-authentication`), schedules notifications (`expo-notifications`), and wraps the app in `AppStateProvider`.
- **Tab Navigator (`(tabs)/_layout.tsx`)**: 9 tabs in a horizontal RTL-scrollable bar (`SafeScrollableTabBar`) with a live badge on `missed`:
  - `index` (خانه), `plan` (برنامه), `missed` (جاافتاده‌ها), `reviews` (مرورها), `quiz` (بانک تست), `courses` (درس‌ها), `learning` (طیف یادگیری), `reports` (گزارش‌ها), `settings` (تنظیمات).
- **Stack / Detail Screens**:
  - `study/[dayId].tsx`: Daily study session logging.
  - `review/[unitId].tsx`: Spaced-repetition review logging.
  - `course/[courseId].tsx`: Per-course progress and details.
  - `copilot.tsx`, `errors.tsx`, `explore.tsx`, `flashcards.tsx`, `focus.tsx`, `mock-exams.tsx`.

## 2. UI System & Styling
- **Typography (`src/src/components/ui.tsx`)**: `RtlText` enforces `textAlign: 'right'`, `writingDirection: 'rtl'`, and maps `fontWeight` to `Vazirmatn-Regular`, `Vazirmatn-Medium`, `Vazirmatn-SemiBold`, `Vazirmatn-Bold`.
- **Layout Primitives (`ui.tsx`)**: `Screen` (maxWidth 520, centered `ScrollView`), `Card`, `PrimaryButton`, `Icon` (`expo-symbols`).
- **Theming (`src/src/constants/palette.ts`)**: `lightPalette` and `darkPalette` via `useAppTheme()`.

## 3. State & Persistence (`src/src/context/app-state.tsx`, `src/src/lib/storage.ts`)
- **State Model (`src/src/types/app.ts`)**: `PersistedState` holds `settings`, `dayStatus`, `studyLogs`, `reviewLogs`, `testErrors`, `dailyHabits`, `examTargets`, `customPlanParts`, `reviewCrisisOffsets`, `majorCourseIds`, `dayDutyMode`, `mockExams`, `flashcards`, `focusSessions`, `brainDumpNotes`, `nightlyAudioNotes`.
- **Durable Storage (`storage.ts`)**: Sequential commit queue in `app-state.tsx` writes to SQLite WAL (`expo-sqlite`) + atomic JSON (`STATE_URI`) + shadow auto-backup (`AUTO_BACKUP_URI`). `loadStateDurably()` falls back across SQLite -> primary JSON -> auto backup -> manual backup -> legacy archive.

## 4. Core Engine (`src/src/lib/`)
- `plan.ts`: `buildPlan()` binds curriculum days to calendar dates and merges `customPlanParts`; `calculateFloatingPace()` computes adaptive daily minutes toward an exam date.
- `reviews.ts`: `buildReviewEvents()` generates spaced-repetition events (`+1, +3, +14, +30, +90` days) with difficulty-weighted interval compression.
- `missed.ts`: `getMissedParts()` computes unlogged past parts while exempting `rest` days.
- `crisis-management.ts`: Smooths overdue review backlogs forward without past-date regression.
- `pace-matrix.ts`, `balance-analysis.ts`, `clinical-insights.ts`, `course-progress.ts`: Analytics, streak freeze, burnout detection, and offline insights.
- `pdf-reports.ts`, `notifications.ts`, `widget-service.ts`, `jalali.ts`, `format.ts`, `quiz-data.ts`.

## 5. Android Native Bridge (`src/android/app/src/main/java/com/personal/masirbalini/schedule/`)
- `WidgetBridgeModule.kt` & `WidgetBridgePackage.kt`: Exposes widget snapshot sync to React Native.
- `MasirBaliniWidgetProvider.kt`: Renders the home-screen widget (`R.layout.masir_balini_widget`).
- `StudyBootReceiver.kt`: Restores alarms/notifications on device boot.
