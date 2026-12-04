import { Sidebar } from '@/components/panel/sidebar';
import { Topbar } from '@/components/panel/topbar';
import { requireUser } from '@/lib/auth/server';

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();

  return (
    <div className="panel-canvas min-h-screen lg:grid lg:grid-cols-[17rem_minmax(0,1fr)]">
      <Sidebar role={user.role} />
      <div className="flex min-h-screen min-w-0 flex-col">
        <Topbar user={{ name: user.name, email: user.email, role: user.role }} />
        <main id="main" className="mx-auto w-full max-w-[92rem] flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <div className="animate-rise">{children}</div>
        </main>
        <footer className="border-t border-border/60 px-4 py-4 text-center text-[11px] text-muted-foreground sm:px-6">
          Yaya Alanı İhlal Tespiti ve Şehir Analiz Platformu · TÜBİTAK 2209-A
        </footer>
      </div>
    </div>
  );
}
