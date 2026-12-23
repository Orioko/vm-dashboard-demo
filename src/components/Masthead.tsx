import './Masthead.css';

import { useAppDispatch, useAppSelector } from '../store';
import { logout } from '../store/sessionSlice';
import { Logo } from './Logo';

const ROLE_LABELS = { viewer: 'Viewer', operator: 'Operator' } as const;

export function Masthead() {
  const dispatch = useAppDispatch();
  const backendName = useAppSelector((state) => state.vms.backend?.name);
  const user = useAppSelector((state) => state.session.user);

  return (
    <header className="masthead">
      <Logo className="masthead__logo" />
      <span className="masthead__title">VM Dashboard</span>
      {backendName && (
        <>
          <span className="masthead__divider" aria-hidden />
          <span className="masthead__context">{backendName}</span>
        </>
      )}
      {user && (
        <div className="masthead__user">
          <span className="masthead__name">{user.name}</span>
          <span className="masthead__role">{ROLE_LABELS[user.role]}</span>
          <button type="button" className="masthead__button" onClick={() => dispatch(logout())}>
            Sign out
          </button>
        </div>
      )}
    </header>
  );
}
