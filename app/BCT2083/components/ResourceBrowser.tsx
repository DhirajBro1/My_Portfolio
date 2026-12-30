'use client';

import { useEffect, useState } from 'react';
import { Search, SlidersHorizontal } from 'lucide-react';
import { RESOURCE_CATEGORIES } from '../constants';
import { ResourceCard, type PublicResource } from './ResourceCard';

interface ResourceResult {
  data: PublicResource[];
  total: number;
  page: number;
  totalPages: number;
}

export default function ResourceBrowser({
  initialCategory = '',
  initialSubject = '',
  initialQuery = '',
  title = 'All resources',
}: {
  initialCategory?: string;
  initialSubject?: string;
  initialQuery?: string;
  title?: string;
}) {
  const [query, setQuery] = useState(initialQuery);
  const [category, setCategory] = useState(initialCategory);
  const [categories, setCategories] = useState<string[]>([...RESOURCE_CATEGORIES]);
  const [sort, setSort] = useState<'newest' | 'oldest'>('newest');
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<ResourceResult>({ data: [], total: 0, page: 1, totalPages: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    fetch('/api/bct2083/categories')
      .then((response) => response.ok ? response.json() as Promise<{ name: string }[]> : Promise.reject())
      .then((items) => setCategories(items.map((item) => item.name)))
      .catch(() => setCategories([...RESOURCE_CATEGORIES]));
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const timeout = setTimeout(async () => {
      setLoading(true);
      setError('');
      const params = new URLSearchParams({ page: String(page), sort });
      if (query.trim()) params.set('q', query.trim());
      if (category) params.set('category', category);
      if (initialSubject) params.set('subject', initialSubject);
      try {
        const response = await fetch(`/api/bct2083/resources?${params}`, { signal: controller.signal });
        if (!response.ok) throw new Error('Resources could not be loaded. Please try again.');
        setResult(await response.json() as ResourceResult);
      } catch (fetchError) {
        if (!controller.signal.aborted) setError(fetchError instanceof Error ? fetchError.message : 'Something went wrong.');
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 180);
    return () => {
      clearTimeout(timeout);
      controller.abort();
    };
  }, [query, category, sort, page, initialSubject]);

  const updateCategory = (value: string) => {
    setCategory(value);
    setPage(1);
  };

  return (
    <section className="scroll-mt-24" aria-labelledby="resources-heading">
      <div className="mb-5 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-blue-700">Resource library</p>
          <h2 id="resources-heading" className="mt-1 text-2xl font-bold text-slate-950">{title}</h2>
        </div>
        <p className="text-sm text-slate-500">{result.total} {result.total === 1 ? 'document' : 'documents'}</p>
      </div>

      <div className="mb-6 grid gap-3 rounded-lg border border-slate-200 bg-white p-3 sm:grid-cols-[minmax(0,1fr)_200px_150px]">
        <label className="flex items-center gap-2 rounded-md border border-slate-200 px-3 focus-within:border-blue-500">
          <Search size={17} className="shrink-0 text-slate-400" />
          <span className="sr-only">Search document titles</span>
          <input value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); }} placeholder="Search document titles..." className="h-10 min-w-0 flex-1 bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400" />
        </label>
        <label className="flex items-center gap-2 rounded-md border border-slate-200 px-3">
          <SlidersHorizontal size={16} className="shrink-0 text-slate-400" />
          <span className="sr-only">Filter by category</span>
          <select value={category} onChange={(event) => updateCategory(event.target.value)} className="h-10 min-w-0 flex-1 bg-transparent text-sm text-slate-700 outline-none">
            <option value="">All categories</option>
            {categories.map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
        </label>
        <label className="flex items-center gap-2 rounded-md border border-slate-200 px-3">
          <span className="sr-only">Sort upload date</span>
          <select value={sort} onChange={(event) => { setSort(event.target.value as 'newest' | 'oldest'); setPage(1); }} className="h-10 w-full bg-transparent text-sm text-slate-700 outline-none">
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
          </select>
        </label>
      </div>

      {error && <div role="alert" className="mb-5 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</div>}
      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" aria-label="Loading resources">
          {Array.from({ length: 6 }, (_, index) => <div key={index} className="h-56 animate-pulse rounded-lg border border-slate-200 bg-slate-100" />)}
        </div>
      ) : result.data.length ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {result.data.map((resource) => <ResourceCard key={resource.id} resource={resource} />)}
        </div>
      ) : !error ? (
        <div className="rounded-lg border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
          <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-blue-50 text-blue-800"><Search size={21} /></div>
          <h3 className="mt-4 text-lg font-bold text-slate-900">No resources found</h3>
          <p className="mt-1 text-sm text-slate-500">Try a different title or category filter.</p>
        </div>
      ) : null}

      {!loading && result.totalPages > 1 && (
        <div className="mt-6 flex items-center justify-center gap-4">
          <button type="button" disabled={page <= 1} onClick={() => setPage((current) => current - 1)} className="rounded-md border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 disabled:cursor-not-allowed disabled:opacity-40">Previous</button>
          <span className="text-sm text-slate-500">Page {page} of {result.totalPages}</span>
          <button type="button" disabled={page >= result.totalPages} onClick={() => setPage((current) => current + 1)} className="rounded-md border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 disabled:cursor-not-allowed disabled:opacity-40">Next</button>
        </div>
      )}
    </section>
  );
}