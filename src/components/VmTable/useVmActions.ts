import { useCallback, useState } from 'react';

import { useAppDispatch, useAppStore } from '../../store';
import { runVmAction } from '../../store/tasksSlice';
import type { VmAction } from '../../types';
import { type ActionPlan, needsConfirmation, planAction } from './actionPlan';

export function useVmActions() {
  const dispatch = useAppDispatch();
  const store = useAppStore();
  const [pendingPlan, setPendingPlan] = useState<ActionPlan | null>(null);

  const run = useCallback(
    ({ action, targets }: ActionPlan) => dispatch(runVmAction({ vmIds: targets.map((vm) => vm.id), action })),
    [dispatch],
  );

  const requestAction = useCallback(
    (vmIds: string[], action: VmAction) => {
      const { vms, tasks } = store.getState();
      const plan = planAction(vmIds.map((id) => vms.entities[id]).filter(Boolean), tasks.requestedVmIds, action);

      if (plan.targets.length === 0) return;
      if (needsConfirmation(plan)) setPendingPlan(plan);
      else run(plan);
    },
    [run, store],
  );

  const confirm = () => {
    if (pendingPlan) run(pendingPlan);
    setPendingPlan(null);
  };

  return { requestAction, pendingPlan, confirm, cancel: () => setPendingPlan(null) };
}
