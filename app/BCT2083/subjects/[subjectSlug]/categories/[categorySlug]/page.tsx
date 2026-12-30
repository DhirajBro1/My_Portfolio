import type { Metadata } from 'next';
import SubjectCategoryDetail from './SubjectCategoryDetail';

export const metadata: Metadata = {
  title: 'Subject category resources',
  description: 'Browse BCT 2083 resources by subject and category.',
};

export default async function SubjectCategoryPage({
  params,
}: {
  params: Promise<{ subjectSlug: string; categorySlug: string }>;
}) {
  const { subjectSlug, categorySlug } = await params;
  return <SubjectCategoryDetail subjectSlug={subjectSlug} categorySlug={categorySlug} />;
}