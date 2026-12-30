'use client';

import { useState } from 'react';
import Image from 'next/image';
import { Download, Eye, FileImage, FileText, X } from 'lucide-react';

export interface PublicResource {
  id: string;
  title: string;
  subjectSlug: string;
  subjectName: string;
  subjectYear?: number;
  subjectSemester?: number;
  category: string;
  description: string;
  fileType: string;
  contentType?: string;
  fileSize: number;
  uploadedAt: string;
  author: string | null;
  previewUrl: string;
  downloadUrl: string;
}

export function formatFileSize(bytes: number) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function ResourceCard({ resource, compact = false }: { resource: PublicResource; compact?: boolean }) {
  const [previewOpen, setPreviewOpen] = useState(false);
  const date = new Date(resource.uploadedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });

  return (
    <>
      <article className="flex min-h-56 flex-col rounded-lg border border-slate-200 bg-white p-5 transition duration-200 hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-md">
        <div className="flex items-start justify-between gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-blue-50 text-blue-800">{resource.contentType?.startsWith('image/') ? <FileImage size={19} /> : <FileText size={19} />}</span>
          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">{resource.category}</span>
        </div>
        <h3 className="mt-4 line-clamp-2 text-base font-bold leading-6 text-slate-950">{resource.title}</h3>
        {!compact && <p className="mt-2 line-clamp-2 text-sm leading-5 text-slate-600">{resource.description || 'No description provided.'}</p>}
        <p className="mt-2 text-xs font-medium text-blue-800">Year {resource.subjectYear ?? 1} · Semester {resource.subjectSemester ?? 1} · {resource.subjectName}</p>
        <div className="mt-auto flex items-center justify-between gap-2 pt-4 text-xs text-slate-500">
          <span>{date} · {formatFileSize(resource.fileSize)}</span>
          {resource.author && <span className="truncate">{resource.author}</span>}
        </div>
        <div className="mt-4 flex gap-2 border-t border-slate-100 pt-3">
          <button type="button" onClick={() => setPreviewOpen(true)} className="inline-flex items-center gap-2 rounded-md bg-blue-700 px-3 py-2 text-sm font-semibold text-white hover:bg-blue-800">
            <Eye size={15} /> Preview
          </button>
          <a href={resource.downloadUrl} className="inline-flex items-center gap-2 rounded-md border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 hover:border-blue-300 hover:text-blue-800">
            <Download size={15} /> Download
          </a>
        </div>
      </article>
      {previewOpen && (
        <div role="dialog" aria-modal="true" aria-label={`Preview ${resource.title}`} className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-3 sm:p-8">
          <div className="flex h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-lg bg-white shadow-2xl">
            <div className="flex items-center justify-between gap-4 border-b border-slate-200 px-4 py-3">
              <div className="min-w-0">
                <h2 className="truncate text-sm font-bold text-slate-950">{resource.title}</h2>
                <p className="text-xs text-slate-500">{resource.subjectName}</p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <a href={resource.downloadUrl} className="inline-flex items-center gap-2 rounded-md bg-blue-700 px-3 py-2 text-sm font-semibold text-white hover:bg-blue-800"><Download size={15} /> Download</a>
                <button type="button" onClick={() => setPreviewOpen(false)} aria-label="Close preview" className="flex size-9 items-center justify-center rounded-md border border-slate-200 text-slate-600 hover:bg-slate-100"><X size={18} /></button>
              </div>
            </div>
            {resource.contentType?.startsWith('image/') ? <div className="flex min-h-0 flex-1 items-center justify-center overflow-auto bg-slate-100 p-4"><Image src={resource.previewUrl} alt={resource.title} width={1600} height={1200} unoptimized className="max-h-full max-w-full object-contain" /></div> : <iframe title={`PDF preview: ${resource.title}`} src={resource.previewUrl} className="min-h-0 flex-1 bg-slate-100" />}
          </div>
        </div>
      )}
    </>
  );
}