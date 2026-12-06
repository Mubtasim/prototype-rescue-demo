import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { ClassCard } from "@/components/ClassCard";
import { Button } from "@/components/ui/button";
import { cancelBooking } from "@/lib/bookings";

export const Route = createFileRoute("/_authenticated/bookings")({
  head: () => ({
    meta: [
      { title: "My bookings — Lumen Yoga" },
      { name: "description", content: "Your upcoming Lumen Yoga classes." },
      { property: "og:title", content: "My bookings — Lumen Yoga" },
      { property: "og:description", content: "Your upcoming Lumen Yoga classes." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: BookingsPage,
});

function BookingsPage() {
  const qc = useQueryClient();
  const { data = [], isLoading } = useQuery({
    queryKey: ["my-bookings"],
    queryFn: async () => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) return [];
      const { data, error } = await supabase
        .from("bookings")
        .select("id, classes!inner(id, name, instructor, starts_at, duration_minutes, description)")
        .eq("user_id", u.user.id)
        .gte("classes.starts_at", new Date().toISOString());
      if (error) throw error;
      return data
        .map((b) => b.classes)
        .sort((a, b) => a.starts_at.localeCompare(b.starts_at));
    },
  });
  const cancel = useMutation({
    mutationFn: cancelBooking,
    onSuccess: () => {
      toast.success("Booking cancelled");
      qc.invalidateQueries({ queryKey: ["my-bookings"] });
      qc.invalidateQueries({ queryKey: ["schedule"] });
    },
    onError: (e) => toast.error(e.message),
  });

  return (
    <div>
      <h1 className="text-3xl">My bookings</h1>
      <p className="mt-1 text-muted-foreground">Your upcoming classes.</p>
      <div className="mt-6 space-y-3">
        {isLoading && <p className="text-muted-foreground">Loading…</p>}
        {!isLoading && data.length === 0 && (
          <div className="rounded-2xl bg-muted p-8 text-center">
            <p className="text-muted-foreground">You have no upcoming classes.</p>
            <Button asChild className="mt-4 rounded-full"><Link to="/schedule">Browse the schedule</Link></Button>
          </div>
        )}
        {data.map((c) => (
          <ClassCard
            key={c.id}
            name={c.name}
            instructor={c.instructor}
            startsAt={c.starts_at}
            duration={c.duration_minutes}
            description={c.description}
            isBooked
            busy={cancel.isPending}
            onCancel={() => cancel.mutate(c.id)}
          />
        ))}
      </div>
    </div>
  );
}
