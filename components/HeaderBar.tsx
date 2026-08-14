'use client';

import { usePathname, useRouter } from 'next/navigation';

export default function HeaderBar() {
  const pathname = usePathname();
  const router = useRouter();

  if (pathname === '/login') return null;

  async function handleLogout() {
    await fetch('/api/auth/logout', { method: 'POST' });
    router.push('/login');
    router.refresh();
  }

  return (
    <header className="flex items-center justify-between px-4 pt-4">
      <div className="flex items-center gap-2">
        <span className="text-2xl">💰</span>
        <h1 className="text-lg font-bold text-gray-900">Net Worth Tracker</h1>
      </div>
      <button
        onClick={handleLogout}
        className="rounded-full bg-gray-100 px-3 py-1.5 text-sm font-medium text-gray-600"
      >
        Logout
      </button>
    </header>
  );
}
