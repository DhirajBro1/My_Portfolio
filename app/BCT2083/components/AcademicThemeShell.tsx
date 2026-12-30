'use client';

import type { ReactNode } from 'react';
import PortalNav from './PortalNav';
import { useAcademicTheme } from './AcademicTheme';

export default function AcademicThemeShell({ children }: { children: ReactNode }) {
  const { theme } = useAcademicTheme();

  return (
    <div className="academic-theme min-h-screen bg-slate-50 text-slate-950" data-theme={theme ?? undefined}>
      <PortalNav />
      <main id="main-content" className="min-h-[calc(100vh-4rem)]">{children}</main>
    </div>
  );
}
