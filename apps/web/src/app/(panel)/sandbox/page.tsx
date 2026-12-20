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
        eyebrow="Model laboratuvarı"
        title="AI Deneme"
        description="Bir fotoğraf yükleyin; dedektörün tespitlerini, skorunu ve karar bandını canlı görün. Görsel kaydedilmez, ihbar oluşturmaz."
      />
      <SandboxClient />
    </>
  );
}
