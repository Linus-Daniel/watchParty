'use client';

import { FormEvent, Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { FiArrowRight } from 'react-icons/fi';
import { useAuth } from '@/context/AuthContext';
import { Wordmark } from './Header';
import ClubPrint from './ClubPrint';
import Button from './Buttton';

type Mode = 'login' | 'signup';

function Form({ mode }: { mode: Mode }) {
  const signup = mode === 'signup';
  const { login, register } = useAuth();
  const router = useRouter();
  const requested = useSearchParams().get('next') ?? '';
  const next = /^(?:\/room(?:\/[a-f0-9]{16}|#(?:create|join))?|\/screenings\/[a-z0-9]+(?:-[a-z0-9]+)*)$/.test(requested) ? requested : '/room';
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const values = new FormData(event.currentTarget);
    const email = String(values.get('email')).trim();
    const password = String(values.get('password'));
    setBusy(true); setError('');
    try {
      if (signup) await register({ name: String(values.get('name')).trim(), email, password });
      else await login({ email, password });
      router.replace(next);
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not sign in. Please try again.'); setBusy(false); }
  }
  return <>
    <form onSubmit={submit} className="form-stack">
      {signup && <label>Your name<input className="room-input" name="name" autoComplete="name" required/></label>}
      <label>Email address<input className="room-input" name="email" type="email" autoComplete="email" required/></label>
      <label>Password<input className="room-input" name="password" type="password" autoComplete={signup ? 'new-password' : 'current-password'} minLength={signup ? 6 : undefined} required/>{signup && <small>At least 6 characters.</small>}</label>
      {error && <p role="alert">{error}</p>}
      <Button disabled={busy}>{busy ? 'One moment…' : signup ? 'Create account' : 'Sign in'} <FiArrowRight/></Button>
    </form>
    <p className="switch-auth">{signup ? 'Already a member?' : 'New to the club?'} <Link href={`/auth/${signup ? 'login' : 'signup'}?next=${encodeURIComponent(next)}`}>{signup ? 'Sign in' : 'Create an account'}</Link></p>
  </>;
}

export default function Admission({ mode }: { mode: Mode }) {
  const signup = mode === 'signup';
  return <div className="admission"><header className="wrap admission-header"><Wordmark/><span className="eyebrow">Member entrance</span></header>
    <main className="wrap admission-main" id="main-content"><section><p className="eyebrow rule-label">The box office</p><h1 className="page-title">{signup ? 'Take a seat.' : 'Welcome back.'}</h1><p className="lede">{signup ? 'Create an account for your first screening.' : 'Sign in to host a screening or join your friends.'}</p>
      <Suspense fallback={<p role="status">Preparing the box office…</p>}><Form mode={mode}/></Suspense>
    </section><aside className="auth-print"><ClubPrint fixed={signup ? 2 : 1}/></aside></main>
  </div>;
}
