import './LoginPage.css';

import { type FormEvent, useState } from 'react';

import { useAppDispatch } from '../store';
import { login } from '../store/sessionSlice';
import { ErrorIcon } from './Icons';
import { Logo } from './Logo';

export function LoginPage() {
  const dispatch = useAppDispatch();
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      await dispatch(login({ name: name.trim(), password })).unwrap();
    } catch (failure) {
      setError((failure as Error).message);
      setPassword('');
      setSubmitting(false);
    }
  };

  return (
    <main className="login">
      <form className="login__form" onSubmit={onSubmit}>
        <h1 className="login__title">
          <Logo className="login__logo" />
          VM Dashboard
        </h1>

        <label className="login__label">
          User name
          <input
            className="field login__field"
            value={name}
            onChange={(event) => setName(event.target.value)}
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            autoFocus
            required
          />
        </label>
        <label className="login__label">
          Password
          <input
            type="password"
            className="field login__field"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete="current-password"
            required
          />
        </label>

        {error && (
          <p className="login__error" role="alert">
            <ErrorIcon />
            {error}
          </p>
        )}

        <button type="submit" className="login__submit" disabled={submitting}>
          {submitting ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
    </main>
  );
}
