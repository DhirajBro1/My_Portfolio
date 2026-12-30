import type { Metadata } from 'next';
import Dashboard from './components/Dashboard';

export const metadata: Metadata = {
  title: 'BCT 2083 Academic Resource Hub',
  description: 'Find and share BCT 2083 lecture notes, lab reports, assignments and question papers by subject.',
  alternates: { canonical: '/BCT2083' },
};

export default function BCT2083Page() {
  return <Dashboard />;
}