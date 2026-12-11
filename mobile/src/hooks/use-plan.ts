import { useMemo } from 'react';

import { useAppState } from '@/context/app-state';
import { buildPlan, getTodayState } from '@/lib/plan';
import { todayIso } from '@/lib/format';

/** The study plan bound to real dates (settings.planStartIso) and to today's date. */
export function usePlan() {
  const { state } = useAppState();
  const startIso = state.settings.planStartIso;
  const days = useMemo(() => buildPlan(startIso, state.customPlanParts), [startIso, state.customPlanParts]);
  const today = todayIso();
  const todayState = useMemo(() => getTodayState(days, today), [days, today]);
  return { days, startIso, today, todayState };
}
