import { Sidebar } from '@/components/panel/sidebar';
import { Topbar } from '@/components/panel/topbar';
import { requireUser } from '@/lib/auth/server';

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();

  return (
    <div className="panel-canvas min-h-screen lg:grid lg:grid-cols-[15rem_minmax(0,1fr)]">
      <Sidebar role={user.role} />
      <div className="flex min-h-screen min-w-0 flex-col">
        <Topbar user={{ name: user.name, email: user.email, role: user.role }} />
        <main id="main" className="mx-auto w-full max-w-[110rem] flex-1 px-4 py-4 sm:px-6">
          {children}
        </main>
        <footer className="flex items-center justify-between gap-3 border-t border-border bg-card px-4 py-1.5 font-mono text-[10px] uppercase tracking-[0.08em] text-muted-foreground sm:px-6">
          <span className="truncate">Yaya Alanı İhlal Tespiti ve Şehir Analiz Platformu</span>
          <span className="shrink-0">TÜBİTAK 2209-A · v0.4.0</span>
        </footer>
      </div>
    </div>
  );
}
