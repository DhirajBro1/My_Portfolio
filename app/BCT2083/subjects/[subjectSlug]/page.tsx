import type { Metadata } from 'next';
import SubjectDetail from './SubjectDetail';

export async function generateMetadata({ params }: { params: Promise<{ subjectSlug: string }> }): Promise<Metadata> {
  const { subjectSlug } = await params;
  const subjectName = subjectSlug.split('-').map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join(' ');
  return {
    title: `${subjectName} resources`,
    description: `Browse notes, assignments, lab reports and other materials for ${subjectName}.`,
    alternates: { canonical: `/BCT2083/subjects/${subjectSlug}` },
  };
}

export default async function SubjectPage({ params }: { params: Promise<{ subjectSlug: string }> }) {
  const { subjectSlug } = await params;
  return <SubjectDetail subjectSlug={subjectSlug} />;
}