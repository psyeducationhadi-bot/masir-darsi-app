---
name: masir-balini-dev
description: >-
  Use this skill when developing, adapting for a new major/grade, testing, or
  building the React Native / Expo Router study planner app (including
  standalone offline Android APK builds on Windows).
---

# Study Planner App — Development & Build Runbook

For the full file-by-file map of screens, libraries, UI primitives, and data schemas, see [architecture.md](./references/architecture.md).

## 1. Adapting the App for Any Major or Grade
The application engine is generic; domain content lives in pluggable data files:
- **Curriculum & Courses**: `src/src/data/seed-data.json` (`meta`, `courses`, `days`, `units`).
- **Quiz Bank**: `src/src/data/quiz/*.json` loaded via `src/src/lib/quiz-data.ts`.
- **Flashcards (SM-2)**: `src/src/data/flashcards-seed.ts`.
- **Exam Targets & Day-Status Labels**: Configured in `src/src/context/app-state.tsx` (`defaultExamTargets`, `defaultMajorCourses`) and UI labels in `index.tsx` / `plan.tsx`.

## 2. Verification & Tests
Run these checks from the workspace root after any TypeScript or logic change:
1. **Typecheck**:
   ```powershell
   cd src; node ./node_modules/typescript/bin/tsc --noEmit
   ```
2. **Core Logic Suite**:
   ```powershell
   node src/tools/verify-cjs.cjs
   ```
3. **Persistence & Upgrade Migration Suite**:
   ```powershell
   node src/tools/test-persistence.cjs
   ```

## 3. Standalone Offline Android APK Build (Windows)
1. **Embed JS Bundle in Debug APK**: Ensure `debuggableVariants = []` is set inside `react { ... }` in `src/android/app/build.gradle` so `createBundleDebugJsAndAssets` bundles `assets/index.android.bundle` and assets directly into the APK.
2. **Target Architecture**: Set `reactNativeArchitectures=arm64-v8a` in `src/android/gradle.properties` to avoid Windows `MAX_PATH` / Ninja failures on multi-ABI builds.
3. **Windows CMake `MAX_PATH` Fix**: If Ninja fails with `Filename longer than 260 characters` or `mkdir ... No such file or directory` in `node_modules` native modules (`react-native-reanimated`, `react-native-safe-area-context`, `react-native-screens`), create NTFS directory junctions (`mklink /J`) inside their `android/` or `android/src/main/jni/` folders pointing to `common` and `build`, and reference `${CMAKE_CURRENT_SOURCE_DIR}/...` in their `CMakeLists.txt`.
4. **Build & Verify**:
   ```powershell
   cd src\android; .\gradlew.bat assembleDebug --console=plain
   ```
   Verify `assets/index.android.bundle` is present inside `src/android/app/build/outputs/apk/debug/app-debug.apk`:
   ```powershell
   tar -tf src\android\app\build\outputs\apk\debug\app-debug.apk | Select-String 'bundle'
   ```
