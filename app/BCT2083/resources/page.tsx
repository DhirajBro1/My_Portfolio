import type { Metadata } from 'next';
import ResourceBrowser from '../components/ResourceBrowser';

export const metadata: Metadata = {
  title: 'Resources',
  description: 'Search, filter and preview BCT 2083 academic resources.',
  alternates: { canonical: '/BCT2083/resources' },
};

export default async function ResourcesPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string; q?: string }>;
}) {
  const params = await searchParams;
  return <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8"><ResourceBrowser initialCategory={params.category ?? ''} initialQuery={params.q ?? ''} title="Browse resources" /></div>;
}