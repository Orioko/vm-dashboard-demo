import taskNames from '../../server/taskNames.json';

const TASK_NAMES: Record<string, string> = taskNames;

export const taskName = (action: string) => TASK_NAMES[action] ?? action;
