import type { Metadata } from 'next';
import ContributionForm from './ContributionForm';

export const metadata: Metadata = {
  title: 'Contribute a resource',
  description: 'Submit a BCT 2083 academic resource for administrator review.',
  alternates: { canonical: '/BCT2083/contribute' },
};

export default function ContributePage() {
  return <ContributionForm />;
}