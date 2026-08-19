'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const TABS = [
  { href: '/', label: 'Dashboard', icon: '🏠' },
  { href: '/members/Amit', label: 'Members', icon: '👥', matchPrefix: '/members' },
  { href: '/add', label: 'Add', icon: '➕' },
  { href: '/insights', label: 'Insights', icon: '📊' },
  { href: '/this-month', label: 'This Month', icon: '📅' },
  { href: '/details', label: 'Details', icon: '🔐' },
];

export default function BottomNav() {
  const pathname = usePathname();

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-40 border-t border-gray-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-2xl justify-between px-0.5">
        {TABS.map((tab) => {
          const isActive =
            tab.href === '/'
              ? pathname === '/'
              : pathname.startsWith(tab.matchPrefix || tab.href);
          return (
            <Link
              key={tab.href}
              href={tab.href}
              className={`flex flex-1 flex-col items-center gap-0.5 px-0.5 py-1.5 text-[9px] font-medium leading-tight ${
                isActive ? 'text-brand-700' : 'text-gray-500'
              }`}
            >
              <span className="text-base leading-none">{tab.icon}</span>
              <span className="text-center">{tab.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
