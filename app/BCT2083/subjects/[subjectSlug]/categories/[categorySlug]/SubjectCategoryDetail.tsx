'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import ResourceBrowser from '../../../../components/ResourceBrowser';

interface Subject { name: string; slug: string; year: number; semester: number }
interface Category { name: string; slug: string }

export default function SubjectCategoryDetail({ subjectSlug, categorySlug }: { subjectSlug: string; categorySlug: string }) {
  const [subject, setSubject] = useState<Subject | null>(null);
  const [category, setCategory] = useState<Category | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      fetch('/api/bct2083/subjects').then((response) => response.ok ? response.json() as Promise<Subject[]> : Promise.reject()),
      fetch('/api/bct2083/categories').then((response) => response.ok ? response.json() as Promise<Category[]> : Promise.reject()),
    ]).then(([subjects, categories]) => {
      setSubject(subjects.find((item) => item.slug === subjectSlug) ?? null);
      setCategory(categorySlug === 'all' ? { name: 'All categories', slug: 'all' } : categories.find((item) => item.slug === categorySlug) ?? null);
    }).catch(() => {
      setSubject(null);
      setCategory(null);
    }).finally(() => setLoading(false));
  }, [subjectSlug, categorySlug]);

  if (loading) return <div className="mx-auto max-w-7xl animate-pulse px-4 py-10 sm:px-6 lg:px-8"><div className="h-10 w-72 rounded bg-slate-200" /><div className="mt-6 h-64 rounded-lg bg-slate-200" /></div>;
  if (!subject || !category) return <div className="mx-auto max-w-3xl px-4 py-20 text-center"><h1 className="text-2xl font-bold">Category not found</h1><p className="mt-2 text-slate-600">This subject category may have been removed.</p><Link href="/BCT2083" className="mt-5 inline-flex items-center gap-2 font-semibold text-blue-800"><ArrowLeft size={16} /> Academic hub</Link></div>;

  return <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
    <Link href={`/BCT2083/subjects/${subject.slug}`} className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-blue-800"><ArrowLeft size={16} /> {subject.name}</Link>
    <header className="mt-5 border-b border-slate-200 pb-6"><p className="text-xs font-bold uppercase tracking-[0.14em] text-blue-700">Year {subject.year ?? 1} · Semester {subject.semester ?? 1} · {subject.name}</p><h1 className="mt-2 text-3xl font-bold text-slate-950">{category.name}</h1></header>
    <div className="pt-8"><ResourceBrowser initialSubject={subject.slug} initialCategory={category.slug === 'all' ? '' : category.name} title={`${category.name} · ${subject.name}`} /></div>
  </div>;
}