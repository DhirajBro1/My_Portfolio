'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, BookOpen } from 'lucide-react';
import { RESOURCE_CATEGORIES } from '../../constants';

interface Subject {
  name: string;
  slug: string;
  code: string;
  description: string;
  resourceCount: number;
  year?: number;
  semester?: number;
}

interface CategoryCount { category: string; count: number }

function categorySlug(value: string) {
  return value.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

export default function SubjectDetail({ subjectSlug }: { subjectSlug: string }) {
  const [subject, setSubject] = useState<Subject | null>(null);
  const [loading, setLoading] = useState(true);
  const [categories, setCategories] = useState<string[]>([...RESOURCE_CATEGORIES]);
  const [categoryCounts, setCategoryCounts] = useState<CategoryCount[]>([]);

  useEffect(() => {
    Promise.all([
      fetch('/api/bct2083/subjects').then((response) => response.ok ? response.json() as Promise<Subject[]> : Promise.reject(new Error('Unable to load subject'))),
      fetch('/api/bct2083/categories').then((response) => response.ok ? response.json() as Promise<{ name: string }[]> : Promise.reject()),
      fetch(`/api/bct2083/resources?subject=${encodeURIComponent(subjectSlug)}&categoryStats=true`).then((response) => response.ok ? response.json() as Promise<{ categoryCounts?: CategoryCount[] }> : Promise.reject()),
    ])
      .then(([subjects, categoryData, categoryResult]) => {
        setSubject(subjects.find((item) => item.slug === subjectSlug) ?? null);
        setCategories(categoryData.map((item) => item.name));
        setCategoryCounts(categoryResult.categoryCounts ?? []);
      })
      .catch(() => setSubject(null))
      .finally(() => setLoading(false));
  }, [subjectSlug]);

  if (loading) return <div className="mx-auto max-w-7xl animate-pulse px-4 py-10 sm:px-6 lg:px-8"><div className="h-40 rounded-lg bg-slate-200" /><div className="mt-8 h-10 w-64 rounded bg-slate-200" /></div>;
  if (!subject) return <div className="mx-auto max-w-3xl px-4 py-20 text-center"><h1 className="text-2xl font-bold">Subject not found</h1><p className="mt-2 text-slate-600">This subject may have been removed or renamed.</p><Link href="/BCT2083#subjects" className="mt-5 inline-flex items-center gap-2 font-semibold text-blue-800"><ArrowLeft size={16} /> All subjects</Link></div>;

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <Link href="/BCT2083#subjects" className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-blue-800"><ArrowLeft size={16} /> All subjects</Link>
      <header className="mt-5 rounded-lg border border-blue-200 bg-white p-6 sm:p-8">
        <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
          <div className="max-w-3xl"><p className="text-xs font-bold uppercase tracking-[0.14em] text-blue-700">Year {subject.year ?? 1} · Semester {subject.semester ?? 1} · {subject.code || 'BCT 2083 subject'}</p><h1 className="mt-2 text-3xl font-bold text-slate-950">{subject.name}</h1><p className="mt-3 leading-6 text-slate-600">{subject.description}</p></div>
          <div className="flex shrink-0 items-center gap-3 rounded-md bg-blue-50 px-4 py-3 text-blue-900"><BookOpen size={20} /><span className="text-sm font-semibold">{subject.resourceCount} resources</span></div>
        </div>
      </header>
      <section className="pt-9" aria-labelledby="subject-categories-heading">
        <div className="mb-4"><p className="text-xs font-bold uppercase tracking-[0.14em] text-blue-700">Organized by type</p><h2 id="subject-categories-heading" className="mt-1 text-xl font-bold text-slate-950">Choose a category</h2></div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          <Link href={`/BCT2083/subjects/${subject.slug}/categories/all`} className="rounded-lg border border-slate-200 bg-white p-4 transition hover:border-blue-300"><span className="block text-sm font-semibold text-slate-900">All categories</span><span className="mt-1 block text-xs text-slate-500">{subject.resourceCount} resources</span></Link>
          {categories.map((category) => <Link key={category} href={`/BCT2083/subjects/${subject.slug}/categories/${categorySlug(category)}`} className="rounded-lg border border-slate-200 bg-white p-4 transition hover:border-blue-300"><span className="block text-sm font-semibold text-slate-900">{category}</span><span className="mt-1 block text-xs text-slate-500">{categoryCounts.find((item) => item.category === category)?.count ?? 0} resources</span></Link>)}
        </div>
      </section>
      <p className="mt-6 text-sm text-slate-500">Choose a category to open its resource collection.</p>
    </div>
  );
}