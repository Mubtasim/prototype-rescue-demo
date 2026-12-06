import { createFileRoute, Link } from "@tanstack/react-router";
import { CalendarHeart, Clock, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/Logo";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Lumen Yoga — Book your class" },
      { name: "description", content: "See the Lumen Yoga schedule and book your spot in a class in seconds." },
      { property: "og:title", content: "Lumen Yoga — Book your class" },
      { property: "og:description", content: "See the Lumen Yoga schedule and book your spot in a class in seconds." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Index() {
  return (
    <div className="min-h-screen bg-calm">
      <header className="mx-auto flex max-w-5xl items-center justify-between px-5 py-5">
        <Logo />
        <Button asChild variant="ghost" className="rounded-full">
          <Link to="/auth">Sign in</Link>
        </Button>
      </header>
      <main className="mx-auto max-w-5xl px-5 pb-16 pt-10 sm:pt-20">
        <p className="text-sm font-semibold uppercase tracking-[0.2em] text-primary">Breathe. Move. Rest.</p>
        <h1 className="mt-4 max-w-2xl text-4xl leading-tight sm:text-6xl">
          Your mat is waiting. Book your next class in a tap.
        </h1>
        <p className="mt-5 max-w-xl text-lg text-muted-foreground">
          See this week's and next week's classes, save your spot, and cancel anytime — no more messages back and forth.
        </p>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row">
          <Button asChild size="lg" className="h-12 rounded-full px-8 shadow-soft">
            <Link to="/auth" search={{ mode: "signup" }}>Create an account</Link>
          </Button>
          <Button asChild size="lg" variant="outline" className="h-12 rounded-full bg-card/60 px-8">
            <Link to="/schedule">View schedule</Link>
          </Button>
        </div>
        <div className="mt-16 grid gap-4 sm:grid-cols-3">
          {[
            { icon: CalendarHeart, t: "Two weeks ahead", d: "Plan your practice with the full schedule." },
            { icon: Clock, t: "Live spots", d: "See exactly how many places are left." },
            { icon: Sparkles, t: "Easy changes", d: "Cancel a booking in one tap if plans change." },
          ].map(({ icon: Icon, t, d }) => (
            <div key={t} className="rounded-2xl bg-card/70 p-5 shadow-soft">
              <Icon className="h-6 w-6 text-primary" />
              <h3 className="mt-3 text-lg">{t}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{d}</p>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
