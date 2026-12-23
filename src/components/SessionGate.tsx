import type { ReactNode } from 'react';
import { useEffect } from 'react';

import { useAppDispatch, useAppSelector } from '../store';
import { fetchSession, needsLogin } from '../store/sessionSlice';
import { LoginPage } from './LoginPage';

const RETRY_MS = 3000;

export function SessionGate({ children }: { children: ReactNode }) {
  const dispatch = useAppDispatch();
  const status = useAppSelector((state) => state.session.status);
  const loginRequired = useAppSelector((state) => needsLogin(state.session));

  useEffect(() => {
    if (status === 'ready') return;

    dispatch(fetchSession());
    const timer = setInterval(() => dispatch(fetchSession()), RETRY_MS);
    return () => clearInterval(timer);
  }, [dispatch, status]);

  if (status === 'ready') return loginRequired ? <LoginPage /> : children;

  return (
    <main className="login">
      <p className="login__status" role="status">
        {status === 'unavailable' ? 'The server does not answer. Retrying…' : 'Connecting…'}
      </p>
    </main>
  );
}
