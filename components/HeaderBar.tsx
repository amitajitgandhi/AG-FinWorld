'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';

const MENU_LINKS = [
  { href: '/', label: 'Dashboard', icon: '🏠' },
  { href: '/members/All', label: 'Details', icon: '👥' },
  { href: '/add', label: 'Add Entry', icon: '➕' },
  { href: '/insights', label: 'Insights', icon: '📊' },
  { href: '/this-month', label: 'This Month', icon: '📅' },
  { href: '/udhar', label: 'Udhar', icon: '🤝' },
  { href: '/details', label: 'PI', icon: '🔐' },
];

export default function HeaderBar() {
  const pathname = usePathname();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);

  if (pathname === '/login') return null;

  async function handleLogout() {
    setMenuOpen(false);
    await fetch('/api/auth/logout', { method: 'POST' });
    router.push('/login');
    router.refresh();
  }

  return (
    <>
      <header className="flex items-center justify-between px-4 pt-4">
        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-label="Open menu"
            onClick={() => setMenuOpen(true)}
            className="flex h-8 w-8 items-center justify-center rounded-full text-xl text-gray-600"
          >
            ☰
          </button>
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

      {menuOpen && (
        <div className="fixed inset-0 z-50 flex">
          <div
            className="flex-1 bg-black/30"
            onClick={() => setMenuOpen(false)}
            aria-hidden="true"
          />
          <nav className="flex w-64 max-w-[80vw] flex-col bg-white p-4 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <p className="text-sm font-semibold text-gray-600">Menu</p>
              <button
                type="button"
                aria-label="Close menu"
                onClick={() => setMenuOpen(false)}
                className="text-xl text-gray-400"
              >
                ✕
              </button>
            </div>
            <div className="flex flex-col gap-1">
              {MENU_LINKS.map((link) => {
                const isActive =
                  link.href === '/' ? pathname === '/' : pathname.startsWith(link.href.split('/All')[0]);
                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    onClick={() => setMenuOpen(false)}
                    className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium ${
                      isActive ? 'bg-brand-50 text-brand-700' : 'text-gray-700'
                    }`}
                  >
                    <span className="text-base">{link.icon}</span>
                    {link.label}
                  </Link>
                );
              })}
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="mt-4 flex items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium text-red-600"
            >
              <span className="text-base">🚪</span>
              Logout
            </button>
          </nav>
        </div>
      )}
    </>
  );
}
