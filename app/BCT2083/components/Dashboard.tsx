'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, BookOpen, ClipboardList, FileQuestion, FlaskConical, Search, UploadCloud } from 'lucide-react';
import { RESOURCE_CATEGORIES } from '../constants';
import { ResourceCard, type PublicResource } from './ResourceCard';

interface Subject {
  id: string;
  name: string;
  slug: string;
  code: string;
  description: string;
  resourceCount: number;
  year?: number;
  semester?: number;
}

const quickLinks = [
  { name: 'Lecture notes', category: RESOURCE_CATEGORIES[0], icon: BookOpen, color: 'bg-blue-50 text-blue-800' },
  { name: 'Lab reports', category: RESOURCE_CATEGORIES[1], icon: FlaskConical, color: 'bg-teal-50 text-teal-800' },
  { name: 'Assignments', category: RESOURCE_CATEGORIES[2], icon: ClipboardList, color: 'bg-amber-50 text-amber-800' },
  { name: 'Question papers', category: RESOURCE_CATEGORIES[4], icon: FileQuestion, color: 'bg-rose-50 text-rose-800' },
];

export default function Dashboard() {
  const router = useRouter();
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [recent, setRecent] = useState<PublicResource[]>([]);
  const [totalResources, setTotalResources] = useState(0);
  const [recentCount, setRecentCount] = useState(0);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([
      fetch('/api/bct2083/subjects').then((response) => {
        if (!response.ok) throw new Error('Subjects could not be loaded');
        return response.json() as Promise<Subject[]>;
      }),
      fetch('/api/bct2083/resources?page=1&sort=newest&stats=true').then((response) => {
        if (!response.ok) throw new Error('Resources could not be loaded');
        return response.json() as Promise<{ data: PublicResource[]; total: number; recentCount: number }>;
      }),
    ]).then(([subjectData, resourceData]) => {
      setSubjects(subjectData);
      setRecent(resourceData.data.slice(0, 4));
      setTotalResources(resourceData.total);
      setRecentCount(resourceData.recentCount);
    }).catch((loadError: unknown) => {
      setError(loadError instanceof Error ? loadError.message : 'Unable to load the dashboard.');
    }).finally(() => setLoading(false));
  }, []);

  const searchResources = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const query = search.trim();
    router.push(`/BCT2083/resources${query ? `?q=${encodeURIComponent(query)}` : ''}`);
  };

  const subjectGroups = subjects.reduce<{ key: string; label: string; subjects: Subject[] }[]>((groups, subject) => {
    const year = subject.year ?? 1;
    const semester = subject.semester ?? 1;
    const key = `${year}-${semester}`;
    const group = groups.find((item) => item.key === key);
    if (group) group.subjects.push(subject);
    else groups.push({ key, label: `Year ${year} · Semester ${semester}`, subjects: [subject] });
    return groups;
  }, []);

  return (
    <>
      <section className="relative overflow-hidden border-b border-slate-200 bg-white">
        <div className="academic-hero-wash pointer-events-none absolute inset-y-0 right-0 hidden w-[44%] bg-[linear-gradient(135deg,#eff6ff_0%,#f8fafc_68%,#e0f2fe_100%)] lg:block" />
        <div className="pointer-events-none absolute right-[14%] top-0 hidden h-full w-px bg-blue-200/70 lg:block" />
        <div className="relative mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:px-6 sm:py-16 lg:grid-cols-[1.2fr_0.8fr] lg:items-center lg:px-8 lg:py-20">
          <div className="max-w-3xl">
            <p className="mb-4 inline-flex items-center gap-2 rounded-full border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-bold uppercase tracking-[0.12em] text-blue-800"><span className="size-1.5 rounded-full bg-blue-600" /> BCT · 2083 cohort</p>
            <h1 className="max-w-2xl text-4xl font-bold leading-tight text-slate-950 sm:text-5xl">BCT 2083 <span className="text-blue-700">Academic Resource Hub</span></h1>
            <p className="mt-5 max-w-xl text-base leading-7 text-slate-600">A shared library for lecture notes, lab reports, assignments and question papers, organized by subject and ready when you need it.</p>
            <form onSubmit={searchResources} className="mt-8 flex max-w-2xl items-center gap-2 rounded-lg border border-slate-200 bg-white p-2 shadow-sm focus-within:border-blue-400 focus-within:ring-4 focus-within:ring-blue-100">
              <Search size={19} className="ml-2 shrink-0 text-slate-400" />
              <label className="sr-only" htmlFor="hub-search">Search academic resources</label>
              <input id="hub-search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search notes, subjects, papers..." className="h-11 min-w-0 flex-1 bg-transparent px-2 text-sm text-slate-900 outline-none placeholder:text-slate-400" />
              <button type="submit" className="rounded-md bg-blue-700 px-4 py-3 text-sm font-semibold text-white hover:bg-blue-800">Search</button>
            </form>
          </div>
          <div className="grid grid-cols-3 divide-x divide-blue-200/80 rounded-lg border border-blue-200/80 bg-white/90 p-5 shadow-sm lg:ml-6">
            <div className="px-2 text-center sm:px-4"><p className="text-3xl font-bold text-slate-950">{loading ? '—' : subjects.length}</p><p className="mt-1 text-xs font-medium text-slate-500 sm:text-sm">Subjects</p></div>
            <div className="px-2 text-center sm:px-4"><p className="text-3xl font-bold text-slate-950">{loading ? '—' : totalResources}</p><p className="mt-1 text-xs font-medium text-slate-500 sm:text-sm">Resources</p></div>
            <div className="px-2 text-center sm:px-4"><p className="text-3xl font-bold text-blue-700">{loading ? '—' : recentCount}</p><p className="mt-1 text-xs font-medium text-slate-500 sm:text-sm">Last 7 days</p></div>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        {error && <p role="alert" className="mb-6 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}. Refresh to retry.</p>}

        <section className="mb-10 flex flex-col justify-between gap-4 rounded-lg border border-blue-200 bg-blue-50 p-5 sm:flex-row sm:items-center sm:p-6">
          <div><h2 className="text-lg font-bold text-slate-950">Have a resource to share?</h2><p className="mt-1 text-sm text-slate-600">Contributions are reviewed before they appear in the library.</p></div>
          <Link href="/BCT2083/contribute" className="inline-flex shrink-0 items-center justify-center gap-2 rounded-md bg-blue-700 px-4 py-3 text-sm font-semibold text-white hover:bg-blue-800"><UploadCloud size={17} /> Contribute a resource</Link>
        </section>

        <section aria-labelledby="quick-access-heading">
          <div className="mb-4 flex items-end justify-between gap-4">
            <div><p className="text-xs font-bold uppercase tracking-[0.14em] text-blue-700">Browse by type</p><h2 id="quick-access-heading" className="mt-1 text-xl font-bold text-slate-950">Quick access</h2></div>
          </div>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {quickLinks.map(({ name, category, icon: Icon, color }) => (
              <Link key={category} href={`/BCT2083/resources?category=${encodeURIComponent(category)}`} className="group flex items-center gap-3 rounded-lg border border-slate-200 bg-white p-4 hover:border-blue-300 hover:shadow-sm">
                <span className={`flex size-10 shrink-0 items-center justify-center rounded-md ${color}`}><Icon size={19} /></span>
                <span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-slate-900">{name}</span><span className="mt-0.5 block text-xs text-slate-500">Browse collection</span></span>
                <ArrowRight size={16} className="shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-blue-700" />
              </Link>
            ))}
          </div>
        </section>

        <section id="subjects" className="scroll-mt-24 pt-12" aria-labelledby="subjects-heading">
          <div className="mb-5 flex items-end justify-between gap-4">
            <div><p className="text-xs font-bold uppercase tracking-[0.14em] text-blue-700">Course library</p><h2 id="subjects-heading" className="mt-1 text-2xl font-bold text-slate-950">Explore subjects</h2></div>
            <Link href="/BCT2083/resources" className="inline-flex items-center gap-1 text-sm font-semibold text-blue-800 hover:text-blue-950">All resources <ArrowRight size={16} /></Link>
          </div>
          {loading ? <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{[1, 2, 3].map((item) => <div key={item} className="h-40 animate-pulse rounded-lg border border-slate-200 bg-slate-100" />)}</div> : subjects.length ? (
            <div className="space-y-8">
              {subjectGroups.map((group) => <section key={group.key} aria-labelledby={`semester-${group.key}`}><h3 id={`semester-${group.key}`} className="mb-4 border-b border-slate-200 pb-2 text-lg font-bold text-slate-900">{group.label}</h3><div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{group.subjects.map((subject) => (
                <Link key={subject.slug} href={`/BCT2083/subjects/${subject.slug}`} className="group rounded-lg border border-slate-200 bg-white p-5 transition duration-200 hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-md">
                  <div className="flex items-start justify-between gap-4"><span className="text-xs font-bold uppercase tracking-wider text-blue-700">{subject.code || 'BCT 2083 subject'}</span><span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">{subject.resourceCount} files</span></div>
                  <h4 className="mt-4 text-lg font-bold text-slate-950 group-hover:text-blue-800">{subject.name}</h4>
                  <p className="mt-2 line-clamp-2 min-h-10 text-sm leading-5 text-slate-600">{subject.description}</p>
                  <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-blue-800">Open subject <ArrowRight size={15} /></span>
                </Link>
              ))}</div></section>)}
            </div>
          ) : <div className="rounded-lg border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">Subjects will appear here once added.</div>}
        </section>

        <section className="pt-12" aria-labelledby="recent-heading">
          <div className="mb-5 flex items-end justify-between gap-4">
            <div><p className="text-xs font-bold uppercase tracking-[0.14em] text-blue-700">Fresh from the library</p><h2 id="recent-heading" className="mt-1 text-2xl font-bold text-slate-950">Recently uploaded</h2></div>
            <Link href="/BCT2083/resources" className="inline-flex items-center gap-1 text-sm font-semibold text-blue-800 hover:text-blue-950">View library <ArrowRight size={16} /></Link>
          </div>
          {loading ? <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{[1, 2, 3, 4].map((item) => <div key={item} className="h-56 animate-pulse rounded-lg border border-slate-200 bg-slate-100" />)}</div> : recent.length ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{recent.map((resource) => <ResourceCard key={resource.id} resource={resource} compact />)}</div>
          ) : <div className="rounded-lg border border-dashed border-slate-300 bg-white px-6 py-12 text-center"><span className="mx-auto flex size-12 items-center justify-center rounded-full bg-blue-50 text-blue-800"><UploadCloud size={21} /></span><h3 className="mt-4 text-lg font-bold text-slate-900">The library is ready for its first upload</h3><p className="mt-1 text-sm text-slate-500">New notes and course materials will show up here.</p><Link href="/BCT2083/resources" className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-blue-800">Browse all resources <ArrowRight size={15} /></Link></div>}
        </section>

        <footer className="mt-14 flex flex-col gap-2 border-t border-slate-200 py-6 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between">
          <p>BCT 2083 Academic Resource Hub</p><Link href="/" className="font-medium text-slate-600 hover:text-blue-800">Back to Dhiraj’s portfolio</Link>
        </footer>
      </div>
    </>
  );
}