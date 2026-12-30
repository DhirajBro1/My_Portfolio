'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, BookOpen, Menu, X } from 'lucide-react';
import AcademicThemeToggle from './AcademicThemeToggle';

export default function PortalNav() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    fetch('/api/bct2083/admin/session')
      .then((response) => response.json() as Promise<{ authenticated: boolean }>)
      .then((data) => setIsAdmin(data.authenticated))
      .catch(() => setIsAdmin(false));
  }, []);

  const links = [
    { href: '/BCT2083', label: 'Dashboard' },
    { href: '/BCT2083#subjects', label: 'Subjects' },
    { href: '/BCT2083/resources?category=Question%20Papers', label: 'Question Papers' },
    { href: '/BCT2083/resources', label: 'Resources' },
    ...(isAdmin ? [{ href: '/admin/admin', label: 'Admin' }] : []),
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur">
      <nav className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-5 px-4 sm:px-6 lg:px-8" aria-label="Academic portal">
        <Link href="/BCT2083" className="flex shrink-0 items-center gap-2.5 text-slate-950">
          <span className="flex size-9 items-center justify-center rounded-lg bg-blue-700 text-white"><BookOpen size={19} /></span>
          <span className="text-sm font-bold">BCT <span className="text-blue-700">2083</span></span>
        </Link>
        <div className="hidden items-center gap-1 lg:flex">
          {links.map((link) => (
            <Link key={link.href} href={link.href} className="rounded-md px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-blue-800">
              {link.label}
            </Link>
          ))}
        </div>
        <Link href="/" className="hidden items-center gap-2 text-sm font-medium text-slate-600 hover:text-blue-800 sm:inline-flex">
          <ArrowLeft size={16} /> Portfolio
        </Link>
        <AcademicThemeToggle />
        <button
          type="button"
          aria-label={menuOpen ? 'Close menu' : 'Open menu'}
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((open) => !open)}
          className="inline-flex size-10 items-center justify-center rounded-md border border-slate-200 text-slate-700 lg:hidden"
        >
          {menuOpen ? <X size={19} /> : <Menu size={19} />}
        </button>
      </nav>
      {menuOpen && (
        <div className="border-t border-slate-200 bg-white px-4 py-3 lg:hidden">
          <div className="mx-auto flex max-w-7xl flex-col gap-1">
            {links.map((link) => (
              <Link key={link.href} href={link.href} onClick={() => setMenuOpen(false)} className="rounded-md px-3 py-3 text-sm font-medium text-slate-700 hover:bg-slate-100">
                {link.label}
              </Link>
            ))}
            <Link href="/" onClick={() => setMenuOpen(false)} className="flex items-center gap-2 rounded-md px-3 py-3 text-sm font-medium text-slate-600 hover:bg-slate-100">
              <ArrowLeft size={16} /> Return to portfolio
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}