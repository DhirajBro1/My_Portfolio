'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { BookOpen, Check, FilePlus2, FileText, LogOut, Plus, Trash2, X } from 'lucide-react';
import { RESOURCE_CATEGORIES as DEFAULT_CATEGORIES } from '../constants';
import { formatFileSize, type PublicResource } from '../components/ResourceCard';
import { useAcademicTheme } from '../components/AcademicTheme';
import AcademicThemeToggle from '../components/AcademicThemeToggle';

interface Subject {
  id: string;
  name: string;
  slug: string;
  code: string;
  description: string;
  resourceCount: number;
  year: number;
  semester: number;
}

interface ResourceResult {
  data: PublicResource[];
  total: number;
}

interface Category { name: string; slug: string; builtIn: boolean }
interface UploadSession { id: string; uploadUrl: string; headers: Record<string, string> }

async function readUploadJson<T>(response: Response): Promise<T> {
  const text = await response.text();
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new Error(text.slice(0, 240) || `Request failed (${response.status})`);
  }
}

interface ResourceForm {
  title: string;
  subjectSlug: string;
  category: string;
  description: string;
  author: string;
}

const emptyResource: ResourceForm = { title: '', subjectSlug: '', category: DEFAULT_CATEGORIES[0], description: '', author: '' };

export default function AdminDashboard({ onSignOut }: { onSignOut?: () => void } = {}) {
  const { theme } = useAcademicTheme();
  const [authenticated, setAuthenticated] = useState(false);
  const [checking, setChecking] = useState(true);
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [resources, setResources] = useState<PublicResource[]>([]);
  const [tab, setTab] = useState<'resources' | 'subjects' | 'categories' | 'contributions'>('contributions');
  const [resourceForm, setResourceForm] = useState<ResourceForm>(emptyResource);
  const [resourceYear, setResourceYear] = useState(1);
  const [resourceSemester, setResourceSemester] = useState(1);
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [editing, setEditing] = useState<PublicResource | null>(null);
  const [subjectForm, setSubjectForm] = useState({ name: '', code: '', description: '', year: 1, semester: 1 });
  const [categories, setCategories] = useState<Category[]>([]);
  const [categoryName, setCategoryName] = useState('');
  const [pending, setPending] = useState<PublicResource[]>([]);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const RESOURCE_CATEGORIES = categories.map((category) => category.name);
  const termSubjects = subjects.filter((subject) => subject.year === resourceYear && subject.semester === resourceSemester);

  useEffect(() => {
    fetch('/api/bct2083/admin/session')
      .then((response) => response.json() as Promise<{ authenticated: boolean }>)
      .then((data) => setAuthenticated(data.authenticated))
      .catch(() => setChecking(false))
      .finally(() => setChecking(false));
  }, []);

  const loadData = async () => {
    const [subjectResponse, resourceResponse, categoryResponse, pendingResponse] = await Promise.all([
      fetch('/api/bct2083/subjects'),
      fetch('/api/bct2083/resources?page=1&sort=newest'),
      fetch('/api/bct2083/categories'),
      fetch('/api/bct2083/resources?status=pending&page=1&sort=newest'),
    ]);
    if (!subjectResponse.ok || !resourceResponse.ok || !categoryResponse.ok || !pendingResponse.ok) throw new Error('Unable to load academic resources.');
    const subjectData = await subjectResponse.json() as Subject[];
    const resourceData = await resourceResponse.json() as ResourceResult;
    const categoryData = await categoryResponse.json() as Category[];
    const pendingData = await pendingResponse.json() as ResourceResult;
    setSubjects(subjectData);
    setResources(resourceData.data);
    setCategories(categoryData);
    setPending(pendingData.data);
    const defaultSubject = subjectData.find((subject) => subject.year === 1 && subject.semester === 1) ?? subjectData[0];
    setResourceForm((current) => ({ ...current, subjectSlug: current.subjectSlug || defaultSubject?.slug || '' }));
  };

  const updateResourceTerm = (year: number, semester: number) => {
    setResourceYear(year);
    setResourceSemester(semester);
    const firstSubject = subjects.find((subject) => subject.year === year && subject.semester === semester);
    setResourceForm((current) => ({ ...current, subjectSlug: firstSubject?.slug ?? '' }));
  };

  useEffect(() => {
    if (!authenticated) return;
    loadData().catch((error: unknown) => setNotice({ type: 'error', text: error instanceof Error ? error.message : 'Unable to load admin data.' }));
  }, [authenticated]);

  const login = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setLoginError('');
    try {
      const response = await fetch('/api/bct2083/admin/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      const data = await response.json() as { error?: string };
      if (!response.ok) throw new Error(data.error ?? 'Unable to sign in.');
      setPassword('');
      setAuthenticated(true);
    } catch (error) {
      setLoginError(error instanceof Error ? error.message : 'Unable to sign in.');
    }
  };

  const logout = async () => {
    if (onSignOut) {
      onSignOut();
      return;
    }
    await fetch('/api/bct2083/admin/session', { method: 'DELETE' });
    setAuthenticated(false);
    setResources([]);
    setSubjects([]);
  };

  const upload = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!file) {
      setNotice({ type: 'error', text: 'Choose a PDF, JPEG or PNG file.' });
      return;
    }
    if (file.size > 25 * 1024 * 1024) {
      setNotice({ type: 'error', text: 'File must be smaller than 25 MB.' });
      return;
    }
    setUploading(true);
    setNotice(null);
    try {
      const response = await fetch('/api/bct2083/resources/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...resourceForm, fileName: file.name, contentType: file.type, size: file.size }),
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
      setNotice({ type: 'success', text: data.message ?? 'Resource uploaded and added to the library.' });
      setFile(null);
      setResourceForm({ ...emptyResource, subjectSlug: subjects[0]?.slug ?? '' });
      const fileInput = document.getElementById('academic-file') as HTMLInputElement | null;
      if (fileInput) fileInput.value = '';
      await loadData();
    } catch (error) {
      setNotice({ type: 'error', text: error instanceof Error ? error.message : 'Upload failed.' });
    } finally {
      setUploading(false);
    }
  };

  const saveEdit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editing) return;
    const form = new FormData(event.currentTarget);
    const response = await fetch(`/api/bct2083/resources/${editing.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(Object.fromEntries(form.entries())),
    });
    const data = await response.json() as { error?: string };
    if (!response.ok) {
      setNotice({ type: 'error', text: data.error ?? 'Unable to update resource.' });
      return;
    }
    setEditing(null);
    setNotice({ type: 'success', text: 'Resource details updated.' });
    await loadData();
  };

  const deleteResource = async (resource: PublicResource) => {
    if (!window.confirm(`Delete “${resource.title}” and its PDF permanently?`)) return;
    const response = await fetch(`/api/bct2083/resources/${resource.id}`, { method: 'DELETE' });
    const data = await response.json() as { error?: string };
    if (!response.ok) {
      setNotice({ type: 'error', text: data.error ?? 'Unable to delete resource.' });
      return;
    }
    setNotice({ type: 'success', text: 'Resource and PDF deleted.' });
    await loadData();
  };

  const addSubject = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const response = await fetch('/api/bct2083/subjects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(subjectForm),
    });
    const data = await response.json() as { error?: string };
    if (!response.ok) {
      setNotice({ type: 'error', text: data.error ?? 'Unable to add subject.' });
      return;
    }
    setSubjectForm({ name: '', code: '', description: '', year: 1, semester: 1 });
    setNotice({ type: 'success', text: 'Subject added to the library.' });
    await loadData();
  };

  const moderateContribution = async (resource: PublicResource, action: 'approve' | 'reject') => {
    if (action === 'reject' && !window.confirm(`Reject and permanently remove “${resource.title}”?`)) return;
    const response = await fetch(`/api/bct2083/resources/${resource.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action }),
    });
    const data = await response.json() as { error?: string };
    if (!response.ok) {
      setNotice({ type: 'error', text: data.error ?? 'Unable to review contribution.' });
      return;
    }
    setNotice({ type: 'success', text: action === 'approve' ? 'Contribution approved and published.' : 'Contribution rejected and removed.' });
    await loadData();
  };

  const addCategory = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const response = await fetch('/api/bct2083/categories', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: categoryName }),
    });
    const data = await response.json() as { error?: string };
    if (!response.ok) {
      setNotice({ type: 'error', text: data.error ?? 'Unable to add category.' });
      return;
    }
    setCategoryName('');
    setNotice({ type: 'success', text: 'Category added.' });
    await loadData();
  };

  const deleteCategory = async (category: Category) => {
    if (category.builtIn || !window.confirm(`Remove category “${category.name}”?`)) return;
    const response = await fetch(`/api/bct2083/categories?slug=${encodeURIComponent(category.slug)}`, { method: 'DELETE' });
    const data = await response.json() as { error?: string };
    if (!response.ok) {
      setNotice({ type: 'error', text: data.error ?? 'Unable to remove category.' });
      return;
    }
    setNotice({ type: 'success', text: 'Category removed.' });
    await loadData();
  };

  const deleteSubject = async (subject: Subject) => {
    if (!window.confirm(`Remove ${subject.name}? Subjects with resources cannot be removed.`)) return;
    const response = await fetch(`/api/bct2083/subjects?slug=${encodeURIComponent(subject.slug)}`, { method: 'DELETE' });
    const data = await response.json() as { error?: string };
    if (!response.ok) {
      setNotice({ type: 'error', text: data.error ?? 'Unable to remove subject.' });
      return;
    }
    setNotice({ type: 'success', text: 'Subject removed.' });
    await loadData();
  };

  if (checking) return <div className="academic-theme min-h-screen bg-slate-50" data-theme={theme ?? undefined}><div className="mx-auto max-w-5xl animate-pulse px-4 py-12"><div className="h-10 w-64 rounded bg-slate-200" /><div className="mt-6 h-56 rounded-lg bg-slate-200" /></div></div>;

  if (!authenticated) return (
    <div className="academic-theme flex min-h-screen items-center bg-slate-50 text-slate-950" data-theme={theme ?? undefined}><div className="mx-auto flex min-h-[calc(100vh-4rem)] max-w-lg items-center px-4 py-12">
      <div className="w-full rounded-lg border border-slate-200 bg-white p-7 shadow-sm sm:p-9">
        <div className="flex size-11 items-center justify-center rounded-md bg-blue-50 text-blue-800"><BookOpen size={21} /></div>
        <p className="mt-6 text-xs font-bold uppercase tracking-[0.14em] text-blue-700">BCT 2083</p>
        <h1 className="mt-2 text-2xl font-bold text-slate-950">Administrator sign in</h1>
        <p className="mt-2 text-sm text-slate-600">Sign in to manage subjects and academic resources.</p>
        <form onSubmit={login} className="mt-6 space-y-4">
          <label className="block text-sm font-semibold text-slate-700">Admin password<input type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} className="mt-2 h-11 w-full rounded-md border border-slate-300 px-3 font-normal outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100" /></label>
          {loginError && <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">{loginError}</p>}
          <button type="submit" className="w-full rounded-md bg-blue-700 px-4 py-3 text-sm font-semibold text-white hover:bg-blue-800">Sign in</button>
        </form>
        <Link href="/BCT2083" className="mt-5 inline-flex text-sm font-medium text-slate-500 hover:text-blue-800">Return to hub</Link>
      </div>
    </div></div>
  );

  return (
    <div className="academic-theme min-h-screen bg-slate-50 text-slate-950" data-theme={theme ?? undefined}><div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-7 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div><p className="text-xs font-bold uppercase tracking-[0.14em] text-blue-700">BCT 2083 · Administration</p><h1 className="mt-1 text-3xl font-bold text-slate-950">Resource manager</h1><p className="mt-2 text-sm text-slate-600">Manage contributions and the public academic library.</p></div>
        <div className="flex items-center gap-2"><AcademicThemeToggle /><button type="button" onClick={logout} className="inline-flex items-center gap-2 self-start rounded-md border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:border-slate-300"><LogOut size={16} /> Sign out</button></div>
      </div>

      {notice && <div role="status" className={`mb-5 rounded-md border px-4 py-3 text-sm ${notice.type === 'success' ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-red-200 bg-red-50 text-red-800'}`}>{notice.text}</div>}

      <div className="mb-6 flex gap-2 border-b border-slate-200">
        {(['contributions', 'resources', 'subjects', 'categories'] as const).map((item) => <button key={item} type="button" onClick={() => setTab(item)} className={`border-b-2 px-4 py-3 text-sm font-semibold capitalize ${tab === item ? 'border-blue-700 text-blue-800' : 'border-transparent text-slate-500 hover:text-slate-800'}`}>{item}{item === 'contributions' ? ` (${pending.length})` : ''}</button>)}
      </div>

      {tab === 'contributions' ? (
        <section className="rounded-lg border border-slate-200 bg-white">
          <div className="border-b border-slate-200 px-5 py-4"><h2 className="font-bold text-slate-950">Pending contributions</h2><p className="mt-1 text-xs text-slate-500">Uploads remain private until approved.</p></div>
          {pending.length ? <ul className="divide-y divide-slate-100">{pending.map((resource) => <li key={resource.id} className="flex flex-col gap-4 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"><div className="min-w-0"><p className="font-semibold text-slate-900">{resource.title}</p><p className="mt-1 text-xs text-slate-500">{resource.subjectName} · {resource.category} · {resource.fileType} · {formatFileSize(resource.fileSize)}{resource.author ? ` · ${resource.author}` : ''}</p><p className="mt-1 text-sm text-slate-600">{resource.description || 'No description provided.'}</p><a className="mt-2 inline-block text-xs font-semibold text-blue-800 underline" href={resource.previewUrl} target="_blank" rel="noreferrer">Preview submission</a></div><div className="flex shrink-0 gap-2"><button type="button" onClick={() => moderateContribution(resource, 'approve')} className="inline-flex items-center gap-1 rounded-md bg-emerald-700 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-800"><Check size={15} /> Approve</button><button type="button" onClick={() => moderateContribution(resource, 'reject')} className="inline-flex items-center gap-1 rounded-md border border-red-200 px-3 py-2 text-sm font-semibold text-red-700 hover:bg-red-50"><X size={15} /> Reject</button></div></li>)}</ul> : <div className="px-5 py-12 text-center text-sm text-slate-500">No contributions are waiting for review.</div>}
        </section>
      ) : tab === 'resources' ? (
        <div className="flex flex-col gap-7">
          <form onSubmit={upload} className="order-1 space-y-4 rounded-lg border border-slate-200 bg-white p-5">
            <div className="flex items-center gap-2"><FilePlus2 size={19} className="text-blue-800" /><h2 className="font-bold text-slate-950">Upload a resource</h2></div>
            <p className="text-xs leading-5 text-slate-500">PDF, JPEG or PNG up to 25 MB. Files stream to MongoDB GridFS.</p>
            <label className="block text-sm font-semibold text-slate-700">Document title<input required maxLength={160} value={resourceForm.title} onChange={(event) => setResourceForm({ ...resourceForm, title: event.target.value })} className="mt-1.5 h-10 w-full rounded-md border border-slate-300 px-3 text-sm font-normal outline-none focus:border-blue-500" /></label>
            <div className="grid gap-3 sm:grid-cols-2"><label className="block text-sm font-semibold text-slate-700">Year<select value={resourceYear} onChange={(event) => updateResourceTerm(Number(event.target.value), resourceSemester)} className="mt-1.5 h-10 w-full rounded-md border border-slate-300 px-3 text-sm font-normal outline-none focus:border-blue-500">{[1, 2, 3, 4].map((year) => <option key={year} value={year}>Year {year}</option>)}</select></label><label className="block text-sm font-semibold text-slate-700">Semester<select value={resourceSemester} onChange={(event) => updateResourceTerm(resourceYear, Number(event.target.value))} className="mt-1.5 h-10 w-full rounded-md border border-slate-300 px-3 text-sm font-normal outline-none focus:border-blue-500"><option value={1}>Semester 1</option><option value={2}>Semester 2</option></select></label></div>
            <label className="block text-sm font-semibold text-slate-700">Subject<select required value={resourceForm.subjectSlug} onChange={(event) => setResourceForm({ ...resourceForm, subjectSlug: event.target.value })} className="mt-1.5 h-10 w-full rounded-md border border-slate-300 px-3 text-sm font-normal outline-none focus:border-blue-500">{termSubjects.map((subject) => <option key={subject.slug} value={subject.slug}>{subject.code ? `${subject.code} · ` : ''}{subject.name}</option>)}</select>{!termSubjects.length && <span className="mt-1 block text-xs font-normal text-slate-500">No subjects in this year and semester yet.</span>}</label>
            <label className="block text-sm font-semibold text-slate-700">Category<select value={resourceForm.category} onChange={(event) => setResourceForm({ ...resourceForm, category: event.target.value })} className="mt-1.5 h-10 w-full rounded-md border border-slate-300 px-3 text-sm font-normal outline-none focus:border-blue-500">{categories.map((category) => <option key={category.slug}>{category.name}</option>)}</select></label>
            <label className="block text-sm font-semibold text-slate-700">Description<textarea rows={3} maxLength={1000} value={resourceForm.description} onChange={(event) => setResourceForm({ ...resourceForm, description: event.target.value })} className="mt-1.5 w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-normal outline-none focus:border-blue-500" /></label>
            <label className="block text-sm font-semibold text-slate-700">Contributor (optional)<input maxLength={100} value={resourceForm.author} onChange={(event) => setResourceForm({ ...resourceForm, author: event.target.value })} className="mt-1.5 h-10 w-full rounded-md border border-slate-300 px-3 text-sm font-normal outline-none focus:border-blue-500" /></label>
            <label className="block text-sm font-semibold text-slate-700">File<input id="academic-file" type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" required onChange={(event) => setFile(event.target.files?.[0] ?? null)} className="mt-1.5 block w-full text-sm font-normal text-slate-600 file:mr-3 file:rounded-md file:border-0 file:bg-blue-50 file:px-3 file:py-2 file:font-semibold file:text-blue-800" /></label>
            <button type="submit" disabled={uploading || !termSubjects.length} className="flex w-full items-center justify-center gap-2 rounded-md bg-blue-700 px-4 py-3 text-sm font-semibold text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50"><Plus size={16} />{uploading ? 'Uploading…' : 'Upload resource'}</button>
          </form>

          <section className="order-2 rounded-lg border border-slate-200 bg-white">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4"><div><h2 className="font-bold text-slate-950">Uploaded resources</h2><p className="mt-1 text-xs text-slate-500">{resources.length} most recent documents</p></div><FileText size={19} className="text-blue-800" /></div>
            {resources.length ? <ul className="divide-y divide-slate-100">{resources.map((resource) => <li key={resource.id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"><div className="min-w-0"><p className="truncate text-sm font-semibold text-slate-900">{resource.title}</p><p className="mt-1 text-xs text-slate-500">{resource.subjectName} · {resource.category} · {formatFileSize(resource.fileSize)}</p></div><div className="flex shrink-0 gap-2"><button type="button" onClick={() => setEditing(resource)} className="rounded-md border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:border-blue-300 hover:text-blue-800">Edit</button><button type="button" onClick={() => deleteResource(resource)} title="Delete resource" className="flex size-9 items-center justify-center rounded-md border border-slate-200 text-slate-500 hover:border-red-200 hover:bg-red-50 hover:text-red-700"><Trash2 size={16} /></button></div></li>)}</ul> : <div className="px-5 py-12 text-center text-sm text-slate-500">No resources uploaded yet.</div>}
          </section>
        </div>
      ) : tab === 'subjects' ? (
        <div className="grid items-start gap-7 lg:grid-cols-[minmax(0,1fr)_340px]">
          <section className="rounded-lg border border-slate-200 bg-white">
            <div className="border-b border-slate-200 px-5 py-4"><h2 className="font-bold text-slate-950">Subjects</h2><p className="mt-1 text-xs text-slate-500">{subjects.length} in the library</p></div>
            <ul className="divide-y divide-slate-100">{subjects.map((subject) => <li key={subject.slug} className="flex items-center justify-between gap-4 px-5 py-4"><div className="min-w-0"><p className="font-semibold text-slate-900">{subject.name}</p><p className="mt-1 text-xs text-slate-500">Year {subject.year} · Semester {subject.semester} · {subject.code || 'No course code'} · {subject.resourceCount} resources</p></div><button type="button" onClick={() => deleteSubject(subject)} title="Remove subject" className="flex size-9 shrink-0 items-center justify-center rounded-md border border-slate-200 text-slate-500 hover:border-red-200 hover:bg-red-50 hover:text-red-700"><Trash2 size={16} /></button></li>)}</ul>
          </section>
          <form onSubmit={addSubject} className="space-y-4 rounded-lg border border-slate-200 bg-white p-5">
            <div className="flex items-center gap-2"><BookOpen size={19} className="text-blue-800" /><h2 className="font-bold text-slate-950">Add subject</h2></div>
            <label className="block text-sm font-semibold text-slate-700">Subject name<input required maxLength={100} value={subjectForm.name} onChange={(event) => setSubjectForm({ ...subjectForm, name: event.target.value })} className="mt-1.5 h-10 w-full rounded-md border border-slate-300 px-3 text-sm font-normal outline-none focus:border-blue-500" /></label>
            <div className="grid grid-cols-2 gap-3"><label className="block text-sm font-semibold text-slate-700">Year<select value={subjectForm.year} onChange={(event) => setSubjectForm({ ...subjectForm, year: Number(event.target.value) })} className="mt-1.5 h-10 w-full rounded-md border border-slate-300 px-3 text-sm font-normal">{[1, 2, 3, 4].map((year) => <option key={year} value={year}>Year {year}</option>)}</select></label><label className="block text-sm font-semibold text-slate-700">Semester<select value={subjectForm.semester} onChange={(event) => setSubjectForm({ ...subjectForm, semester: Number(event.target.value) })} className="mt-1.5 h-10 w-full rounded-md border border-slate-300 px-3 text-sm font-normal"><option value={1}>Semester 1</option><option value={2}>Semester 2</option></select></label></div>
            <label className="block text-sm font-semibold text-slate-700">Course code<input maxLength={30} value={subjectForm.code} onChange={(event) => setSubjectForm({ ...subjectForm, code: event.target.value })} className="mt-1.5 h-10 w-full rounded-md border border-slate-300 px-3 text-sm font-normal outline-none focus:border-blue-500" /></label>
            <label className="block text-sm font-semibold text-slate-700">Description<textarea rows={3} maxLength={400} value={subjectForm.description} onChange={(event) => setSubjectForm({ ...subjectForm, description: event.target.value })} className="mt-1.5 w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-normal outline-none focus:border-blue-500" /></label>
            <button type="submit" className="flex w-full items-center justify-center gap-2 rounded-md bg-blue-700 px-4 py-3 text-sm font-semibold text-white hover:bg-blue-800"><Plus size={16} /> Add subject</button>
          </form>
        </div>
      ) : (
        <div className="grid items-start gap-7 lg:grid-cols-[minmax(0,1fr)_340px]">
          <section className="rounded-lg border border-slate-200 bg-white"><div className="border-b border-slate-200 px-5 py-4"><h2 className="font-bold text-slate-950">Resource categories</h2><p className="mt-1 text-xs text-slate-500">Built-in categories and custom categories</p></div><ul className="divide-y divide-slate-100">{categories.map((category) => <li key={category.slug} className="flex items-center justify-between gap-3 px-5 py-4"><div><p className="text-sm font-semibold text-slate-900">{category.name}</p><p className="text-xs text-slate-500">{category.builtIn ? 'Built in' : 'Custom'}</p></div>{!category.builtIn && <button type="button" onClick={() => deleteCategory(category)} aria-label={`Remove ${category.name}`} className="flex size-9 items-center justify-center rounded-md border border-slate-200 text-slate-500 hover:border-red-200 hover:bg-red-50 hover:text-red-700"><Trash2 size={16} /></button>}</li>)}</ul></section>
          <form onSubmit={addCategory} className="space-y-4 rounded-lg border border-slate-200 bg-white p-5"><div className="flex items-center gap-2"><Plus size={19} className="text-blue-800" /><h2 className="font-bold text-slate-950">Add category</h2></div><label className="block text-sm font-semibold text-slate-700">Category name<input required maxLength={60} value={categoryName} onChange={(event) => setCategoryName(event.target.value)} className="mt-1.5 h-10 w-full rounded-md border border-slate-300 px-3 text-sm font-normal outline-none focus:border-blue-500" /></label><button type="submit" className="flex w-full items-center justify-center gap-2 rounded-md bg-blue-700 px-4 py-3 text-sm font-semibold text-white hover:bg-blue-800"><Plus size={16} /> Add category</button></form>
        </div>
      )}

      {editing && <div role="dialog" aria-modal="true" aria-labelledby="edit-resource-title" className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"><form onSubmit={saveEdit} className="w-full max-w-lg space-y-4 rounded-lg bg-white p-6 shadow-xl"><h2 id="edit-resource-title" className="text-xl font-bold text-slate-950">Edit resource</h2><label className="block text-sm font-semibold text-slate-700">Title<input name="title" defaultValue={editing.title} required maxLength={160} className="mt-1.5 h-10 w-full rounded-md border border-slate-300 px-3 font-normal" /></label><label className="block text-sm font-semibold text-slate-700">Subject<select name="subjectSlug" defaultValue={editing.subjectSlug} className="mt-1.5 h-10 w-full rounded-md border border-slate-300 px-3 font-normal">{subjects.map((subject) => <option key={subject.slug} value={subject.slug}>{subject.name}</option>)}</select></label><label className="block text-sm font-semibold text-slate-700">Category<select name="category" defaultValue={editing.category} className="mt-1.5 h-10 w-full rounded-md border border-slate-300 px-3 font-normal">{RESOURCE_CATEGORIES.map((category) => <option key={category}>{category}</option>)}</select></label><label className="block text-sm font-semibold text-slate-700">Description<textarea name="description" defaultValue={editing.description} maxLength={1000} rows={3} className="mt-1.5 w-full rounded-md border border-slate-300 px-3 py-2 font-normal" /></label><label className="block text-sm font-semibold text-slate-700">Contributor<input name="author" defaultValue={editing.author ?? ''} maxLength={100} className="mt-1.5 h-10 w-full rounded-md border border-slate-300 px-3 font-normal" /></label><div className="flex justify-end gap-2 pt-2"><button type="button" onClick={() => setEditing(null)} className="rounded-md border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700">Cancel</button><button type="submit" className="rounded-md bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800">Save changes</button></div></form></div>}
    </div></div>
  );
}