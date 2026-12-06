import { createFileRoute, Link, Outlet, redirect, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { CalendarDays, LogOut, Settings2, Ticket } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useIsAdmin } from "@/hooks/use-is-admin";
import { Logo } from "@/components/Logo";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    const { data } = await supabase.auth.getUser();
    if (!data.user) throw redirect({ to: "/auth" });
  },
  component: AppLayout,
});

function AppLayout() {
  const { data: isAdmin } = useIsAdmin();
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  async function signOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  }

  const links = [
    { to: "/schedule", label: "Schedule", icon: CalendarDays },
    { to: "/bookings", label: "My bookings", icon: Ticket },
    ...(isAdmin ? [{ to: "/admin", label: "Studio", icon: Settings2 }] : []),
  ] as const;

  return (
    <div className="min-h-screen bg-background pb-24 sm:pb-10">
      <header className="sticky top-0 z-20 border-b border-border/60 bg-background/85 backdrop-blur">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-5 py-3">
          <Link to="/schedule"><Logo /></Link>
          <nav className="hidden items-center gap-1 sm:flex">
            {links.map((l) => (
              <Link key={l.to} to={l.to} className="rounded-full px-4 py-2 text-sm text-muted-foreground hover:bg-muted" activeProps={{ className: "bg-accent text-accent-foreground" }}>
                {l.label}
              </Link>
            ))}
          </nav>
          <button onClick={signOut} className="inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-sm text-muted-foreground hover:bg-muted">
            <LogOut className="h-4 w-4" /> <span>Sign out</span>
          </button>
        </div>
      </header>
      <main className="mx-auto max-w-4xl px-4 py-6 sm:px-5">
        <Outlet />
      </main>
      <nav className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-card/95 backdrop-blur sm:hidden">
        <div className="mx-auto flex max-w-md justify-around px-2 pb-[env(safe-area-inset-bottom)]">
          {links.map((l) => (
            <Link key={l.to} to={l.to} className="flex flex-1 flex-col items-center gap-1 py-2.5 text-xs text-muted-foreground" activeProps={{ className: "text-primary font-semibold" }}>
              <l.icon className="h-5 w-5" />
              {l.label}
            </Link>
          ))}
        </div>
      </nav>
    </div>
  );
}
