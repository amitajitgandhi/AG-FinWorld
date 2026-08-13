import type { Metadata } from 'next';
import './globals.css';
import BottomNav from '@/components/BottomNav';
import HeaderBar from '@/components/HeaderBar';

export const metadata: Metadata = {
  title: 'Net Worth Tracker',
  description: 'Family net worth tracking',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen text-gray-900">
        <div className="mx-auto max-w-2xl pb-24">
          <HeaderBar />
          <main className="px-4 pt-4">{children}</main>
        </div>
        <BottomNav />
      </body>
    </html>
  );
}
