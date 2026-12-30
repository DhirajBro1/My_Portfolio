import { redirect } from 'next/navigation';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Admin',
  description: 'Open the unified portfolio administration panel.',
  robots: { index: false, follow: false },
};

export default function AcademicAdminPage() {
  redirect('/admin/admin');
}