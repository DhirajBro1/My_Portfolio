'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, UploadCloud } from 'lucide-react';
import { RESOURCE_CATEGORIES } from '../constants';

interface Subject { name: string; slug: string; year: number; semester: number }
interface UploadSession { id: string; uploadUrl: string; headers: Record<string, string> }

async function readUploadJson<T>(response: Response): Promise<T> {
  const text = await response.text();
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new Error(text.slice(0, 240) || `Request failed (${response.status})`);
  }
}

export default function ContributionForm() {
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [year, setYear] = useState(1);
  const [semester, setSemester] = useState(1);
  const [categories, setCategories] = useState<string[]>([...RESOURCE_CATEGORIES]);
  const [file, setFile] = useState<File | null>(null);
  const [form, setForm] = useState<{ title: string; subjectSlug: string; category: string; description: string; author: string }>({ title: '', subjectSlug: '', category: RESOURCE_CATEGORIES[0], description: '', author: '' });
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ error: boolean; text: string } | null>(null);
  const termSubjects = subjects.filter((subject) => subject.year === year && subject.semester === semester);

  const updateTerm = (nextYear: number, nextSemester: number) => {
    setYear(nextYear);
    setSemester(nextSemester);
    const firstSubject = subjects.find((subject) => subject.year === nextYear && subject.semester === nextSemester);
    setForm((current) => ({ ...current, subjectSlug: firstSubject?.slug ?? '' }));
  };

  useEffect(() => {
    Promise.all([
      fetch('/api/bct2083/subjects').then((response) => response.json() as Promise<Subject[]>),
      fetch('/api/bct2083/categories').then((response) => response.json() as Promise<{ name: string }[]>),
    ]).then(([subjectData, categoryData]) => {
      setSubjects(subjectData);
      setCategories(categoryData.map((item) => item.name));
      const defaultSubject = subjectData.find((subject) => subject.year === 1 && subject.semester === 1) ?? subjectData[0];
      setForm((current) => ({ ...current, subjectSlug: defaultSubject?.slug ?? '', category: categoryData[0]?.name ?? RESOURCE_CATEGORIES[0] }));
    }).catch(() => setNotice({ error: true, text: 'Unable to load subjects and categories. Refresh and try again.' }));
  }, []);

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formElement = event.currentTarget;
    if (!file) return setNotice({ error: true, text: 'Choose a PDF, JPEG or PNG file.' });
    if (file.size > 25 * 1024 * 1024) return setNotice({ error: true, text: 'File must be 25 MB or smaller.' });
    setBusy(true);
    setNotice(null);
    try {
      const response = await fetch('/api/bct2083/resources/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...form, fileName: file.name, contentType: file.type, size: file.size }),
      });
      const session = await readUploadJson<UploadSession & { error?: string }>(response);
      if (!response.ok) throw new Error(session.error ?? 'Unable to prepare upload.');
      const storageResponse = await fetch(session.uploadUrl, { method: 'PUT', headers: session.headers, body: file });
      if (!storageResponse.ok) {
        const errorText = await storageResponse.text();
        throw new Error(`Storage upload failed (${storageResponse.status}): ${errorText.slice(0, 160)}`);
      }
      const completeResponse = await fetch(`/api/bct2083/resources/${session.id}/complete`, { method: 'POST' });
      const data = await readUploadJson<{ error?: string; message?: string }>(completeResponse);
      if (!completeResponse.ok) throw new Error(data.error ?? 'Unable to verify uploaded file.');
      setNotice({ error: false, text: data.message ?? 'Contribution submitted for review.' });
      setFile(null);
      const defaultSubject = subjects.find((subject) => subject.year === year && subject.semester === semester);
      setForm({ title: '', subjectSlug: defaultSubject?.slug ?? '', category: categories[0] ?? RESOURCE_CATEGORIES[0], description: '', author: '' });
      formElement.reset();
    } catch (error) {
      setNotice({ error: true, text: error instanceof Error ? error.message : 'Unable to submit resource.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6 lg:px-8">
      <Link href="/BCT2083" className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-blue-800"><ArrowLeft size={16} /> Back to hub</Link>
      <header className="mt-6"><p className="text-xs font-bold uppercase tracking-[0.14em] text-blue-700">Student contribution</p><h1 className="mt-2 text-3xl font-bold text-slate-950">Share a resource</h1><p className="mt-3 text-sm leading-6 text-slate-600">Your upload stays private until an administrator reviews and approves it.</p></header>
      <form onSubmit={submit} className="mt-7 space-y-5 rounded-lg border border-slate-200 bg-white p-5 sm:p-7">
        <label className="block text-sm font-semibold text-slate-700">Resource title<input required maxLength={160} value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} className="mt-1.5 h-11 w-full rounded-md border border-slate-300 px-3 font-normal outline-none focus:border-blue-500" /></label>
        <div className="grid gap-3 sm:grid-cols-2"><label className="block text-sm font-semibold text-slate-700">Year<select value={year} onChange={(event) => updateTerm(Number(event.target.value), semester)} className="mt-1.5 h-11 w-full rounded-md border border-slate-300 px-3 font-normal outline-none focus:border-blue-500">{[1, 2, 3, 4].map((item) => <option key={item} value={item}>Year {item}</option>)}</select></label><label className="block text-sm font-semibold text-slate-700">Semester<select value={semester} onChange={(event) => updateTerm(year, Number(event.target.value))} className="mt-1.5 h-11 w-full rounded-md border border-slate-300 px-3 font-normal outline-none focus:border-blue-500"><option value={1}>Semester 1</option><option value={2}>Semester 2</option></select></label></div>
        <label className="block text-sm font-semibold text-slate-700">Subject<select required value={form.subjectSlug} onChange={(event) => setForm({ ...form, subjectSlug: event.target.value })} className="mt-1.5 h-11 w-full rounded-md border border-slate-300 px-3 font-normal outline-none focus:border-blue-500">{termSubjects.map((subject) => <option key={subject.slug} value={subject.slug}>{subject.name}</option>)}</select>{!termSubjects.length && <span className="mt-1 block text-xs font-normal text-slate-500">No subjects in this year and semester yet.</span>}</label>
        <label className="block text-sm font-semibold text-slate-700">Category<select value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })} className="mt-1.5 h-11 w-full rounded-md border border-slate-300 px-3 font-normal outline-none focus:border-blue-500">{categories.map((category) => <option key={category}>{category}</option>)}</select></label>
        <label className="block text-sm font-semibold text-slate-700">Description<textarea rows={3} maxLength={1000} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} className="mt-1.5 w-full rounded-md border border-slate-300 px-3 py-2 font-normal outline-none focus:border-blue-500" /></label>
        <label className="block text-sm font-semibold text-slate-700">Your name (optional)<input maxLength={100} value={form.author} onChange={(event) => setForm({ ...form, author: event.target.value })} className="mt-1.5 h-11 w-full rounded-md border border-slate-300 px-3 font-normal outline-none focus:border-blue-500" /></label>
        <label className="block text-sm font-semibold text-slate-700">File<input required type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" onChange={(event) => setFile(event.target.files?.[0] ?? null)} className="mt-1.5 block w-full text-sm font-normal text-slate-600 file:mr-3 file:rounded-md file:border-0 file:bg-blue-50 file:px-3 file:py-2 file:font-semibold file:text-blue-800" /><span className="mt-1 block text-xs font-normal text-slate-500">PDF, JPEG or PNG · maximum 25 MB</span></label>
        {notice && <p role={notice.error ? 'alert' : 'status'} className={`rounded-md border px-3 py-2 text-sm ${notice.error ? 'border-red-200 bg-red-50 text-red-800' : 'border-emerald-200 bg-emerald-50 text-emerald-800'}`}>{notice.text}</p>}
        <button type="submit" disabled={busy || !termSubjects.length} className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-blue-700 px-4 py-3 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50"><UploadCloud size={17} />{busy ? 'Submitting…' : 'Submit for review'}</button>
      </form>
    </div>
  );
}