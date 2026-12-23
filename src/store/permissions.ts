import type { RootState } from './index';

export const selectReadOnly = ({ vms, session }: RootState) =>
  (vms.backend?.readOnly ?? false) || session.user?.role === 'viewer';

export const selectCanSimulate = (state: RootState) =>
  (state.vms.backend?.simulation ?? false) && !selectReadOnly(state);
