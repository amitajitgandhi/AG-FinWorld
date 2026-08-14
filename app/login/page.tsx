'use client';

import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginForm />
    </Suspense>
  );
}

function LoginForm() {
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const searchParams = useSearchParams();

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        setError(body.error || 'Login failed');
        setLoading(false);
        return;
      }
      const next = searchParams.get('next') || '/';
      // Full browser navigation (not router.push) so the request is guaranteed
      // to include the just-set auth cookie and middleware sees it immediately.
      // router.push/refresh here was leaving the button stuck on "Signing in..."
      // because the client-side transition could race with middleware's cookie check.
      window.location.href = next;
    } catch {
      setError('Something went wrong. Try again.');
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center px-6">
      <div className="mb-8 flex flex-col items-center gap-2">
        <span className="text-4xl">💰</span>
        <h1 className="text-xl font-bold">Net Worth Tracker</h1>
        <p className="text-sm text-gray-500">Family finances, all in one place</p>
      </div>
      <form onSubmit={handleSubmit} className="card w-full max-w-sm">
        <label className="label" htmlFor="password">
          Password
        </label>
        <input
          id="password"
          type="password"
          className="input"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoFocus
          required
        />
        {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
        <button type="submit" disabled={loading} className="btn-primary mt-4 w-full">
          {loading ? 'Signing in...' : 'Sign in'}
        </button>
      </form>
    </div>
  );
}
