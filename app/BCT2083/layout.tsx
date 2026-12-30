import type { Metadata } from 'next';
import AcademicThemeShell from './components/AcademicThemeShell';

export const metadata: Metadata = {
  title: {
    default: 'BCT 2083 Academic Resource Hub',
    template: '%s | BCT 2083',
  },
  description: 'A shared BCT 2083 library for lecture notes, lab reports, assignments, reference materials and question papers.',
};

export default function AcademicLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <AcademicThemeShell>{children}</AcademicThemeShell>;
}