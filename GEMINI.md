# Study Planner App — Workspace Rules

## 1. Architecture & Stack
- This is a **React Native / Expo Router** TypeScript application (`src/src/...`), **not** a native Kotlin/Compose app.
- Do **not** add Jetpack Compose screens, Room databases, Hilt DI, or native ViewModels under `src/android/`.
- Native Android code under `src/android/app/src/main/java/com/personal/masirbalini/schedule/` is strictly limited to `MainActivity.kt`, `MainApplication.kt`, `MasirBaliniWidgetProvider.kt`, `StudyBootReceiver.kt`, `WidgetBridgeModule.kt`, and `WidgetBridgePackage.kt`.

## 2. Schedule & Data Integrity
- **Immutable User Schedule**: Never automatically or silently shift, delete, or reschedule `customPlanParts`, topic sequences, or spaced-review dates. `setDayDutyMode` in `src/src/context/app-state.tsx` must only record `dayDutyMode` and must never mutate `customPlanParts`. Overdue items belong exclusively in the Missed / optional compensation views unless explicitly confirmed by the user.
- **Zero Data Loss**: Never add version-gated wipes (such as `legacy = version < 5`) in `normalizeState` (`src/src/context/app-state.tsx`). Always preserve and merge `studyLogs`, `reviewLogs`, `testErrors`, and user notes across upgrades.
- **Durable Storage**: Keep multi-layer persistence intact in `src/src/lib/storage.ts` (SQLite WAL + legacy DB fallback -> atomic JSON -> auto/manual/legacy backups).
- **Protected Destructive Actions**: Destructive operations in `src/src/app/(tabs)/settings.tsx` (such as `resetData`, plan start date shifts, and auto-align to exam) must require explicit PIN confirmation via `requestProtectedAction`.

## 3. Domain-Agnostic Content Layer
- Keep the core engine (`src/src/lib/*`, `src/src/context/app-state.tsx`, `src/src/components/*`) decoupled from any specific major, grade, or fixed-duration curriculum.
- Curriculum days, courses, review units, quiz banks, flashcards, exam targets, and day-status labels are pluggable data/configuration (`src/src/data/seed-data.json`, `src/src/data/flashcards-seed.ts`, `src/src/data/quiz/*.json`) that can be adapted for any field of study or grade level.
