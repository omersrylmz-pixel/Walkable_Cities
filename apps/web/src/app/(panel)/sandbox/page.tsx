import { PageHeader } from '@/components/ui/page-header';
import { requireRole } from '@/lib/auth/server';

import { SandboxClient } from './sandbox-client';

export const metadata = { title: 'AI Deneme' };
export const dynamic = 'force-dynamic';

export default async function SandboxPage() {
  await requireRole(['municipality_admin', 'moderator'], '/sandbox');

  return (
    <>
      <PageHeader
        eyebrow="Model testi"
        title="AI Deneme"
        description="Kendi fotoğrafını yükle; eğitilmiş dedektörün ne bulduğunu, skorunu ve vereceği kararı canlı gör. Bu alan ihbar oluşturmaz."
      />
      <SandboxClient />
    </>
  );
}
