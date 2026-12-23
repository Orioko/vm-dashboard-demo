import { describe, expect, it } from 'vitest';

import type { Vm } from '../../types';
import { needsConfirmation, planAction } from './actionPlan';

const vm = (id: string, status: Vm['status']) => ({ id, status }) as Vm;

describe('planAction', () => {
  it('keeps only the VMs the action applies to', () => {
    const vms = [vm('1', 'running'), vm('2', 'stopped'), vm('3', 'running'), vm('4', 'paused')];
    const plan = planAction(vms, { '3': true }, 'stop');

    expect(plan.targets.map(({ id }) => id)).toEqual(['1']);
    expect(plan.skippedCount).toBe(3);
  });

  it('can force a VM to stop while it is shutting down, but not while it restarts', () => {
    const vms = [vm('1', 'stopping'), vm('2', 'rebooting'), vm('3', 'stopped'), vm('4', 'paused')];
    expect(planAction(vms, {}, 'forceStop').targets.map(({ id }) => id)).toEqual(['1', '4']);
  });

  it('asks before anything disruptive or bulk, but not before powering on one VM', () => {
    const stopped = [vm('1', 'stopped'), vm('2', 'stopped')];

    expect(needsConfirmation(planAction(stopped.slice(0, 1), {}, 'start'))).toBe(false);
    expect(needsConfirmation(planAction(stopped, {}, 'start'))).toBe(true);
    expect(needsConfirmation(planAction([vm('1', 'running')], {}, 'stop'))).toBe(true);
    expect(needsConfirmation(planAction([vm('1', 'running')], {}, 'reboot'))).toBe(true);
    expect(needsConfirmation(planAction([vm('1', 'running')], {}, 'forceStop'))).toBe(true);
  });
});
