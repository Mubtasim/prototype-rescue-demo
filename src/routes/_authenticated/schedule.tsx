import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { ClassCard } from "@/components/ClassCard";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { twoWeekRange, type ScheduleClass } from "@/lib/schedule";
import { studioDayKey, studioFormat, zoneCity } from "@/lib/studio-time";
import { bookClass, cancelBooking } from "@/lib/bookings";

export const Route = createFileRoute("/_authenticated/schedule")({
  head: () => ({
    meta: [
      { title: "Class schedule — Lumen Yoga" },
      { name: "description", content: "This week's and next week's yoga classes at Lumen Yoga." },
      { property: "og:title", content: "Class schedule — Lumen Yoga" },
      { property: "og:description", content: "This week's and next week's yoga classes at Lumen Yoga." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: SchedulePage,
});

function SchedulePage() {
  const qc = useQueryClient();
  const [week, setWeek] = useState<"this" | "next">("this");
  const range = twoWeekRange();
  const { data = [], isLoading } = useQuery({
    queryKey: ["schedule", range.from.toISOString()],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("class_schedule", {
        _from: range.from.toISOString(),
        _to: range.to.toISOString(),
      });
      if (error) throw error;
      return (data ?? []) as ScheduleClass[];
    },
  });
  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["schedule"] });
    qc.invalidateQueries({ queryKey: ["my-bookings"] });
  };
  const book = useMutation({
    mutationFn: bookClass,
    onSuccess: () => { toast.success("You're booked in. See you on the mat!"); invalidate(); },
    onError: (e) => { toast.error(e.message); invalidate(); },
  });
  const cancel = useMutation({
    mutationFn: cancelBooking,
    onSuccess: () => { toast.success("Booking cancelled"); invalidate(); },
    onError: (e) => toast.error(e.message),
  });

  const list = data.filter((c) =>
    week === "this" ? new Date(c.starts_at) < range.nextWeek : new Date(c.starts_at) >= range.nextWeek,
  );
  // Group by the studio's calendar day, not the viewer's.
  const days: { key: string; day: Date; items: ScheduleClass[] }[] = [];
  for (const c of list) {
    const d = new Date(c.starts_at);
    const key = studioDayKey(d);
    const last = days[days.length - 1];
    if (last && last.key === key) last.items.push(c);
    else days.push({ key, day: d, items: [c] });
  }

  return (
    <div>
      <h1 className="text-3xl">Class schedule</h1>
      <p className="mt-1 text-muted-foreground">Pick a class and save your spot. Times are studio time ({zoneCity()}).</p>
      <Tabs value={week} onValueChange={(v) => setWeek(v as "this" | "next")} className="mt-5">
        <TabsList className="h-11 w-full rounded-full p-1 sm:w-auto">
          <TabsTrigger value="this" className="rounded-full px-6">This week</TabsTrigger>
          <TabsTrigger value="next" className="rounded-full px-6">Next week</TabsTrigger>
        </TabsList>
      </Tabs>
      <div className="mt-6 space-y-8">
        {isLoading && <p className="text-muted-foreground">Loading classes…</p>}
        {!isLoading && days.length === 0 && (
          <p className="rounded-2xl bg-muted p-6 text-center text-muted-foreground">No classes scheduled for this week yet.</p>
        )}
        {days.map(({ key, day, items }) => (
          <section key={key}>
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-muted-foreground">
              {studioFormat.dayHeading(day)}
            </h2>
            <div className="space-y-3">
              {items.map((c) => (
                <ClassCard
                  key={c.id}
                  name={c.name}
                  instructor={c.instructor}
                  startsAt={c.starts_at}
                  duration={c.duration_minutes}
                  description={c.description}
                  capacity={c.capacity}
                  booked={c.booked_count}
                  isBooked={c.is_booked}
                  busy={book.isPending || cancel.isPending}
                  onBook={() => book.mutate(c.id)}
                  onCancel={() => cancel.mutate(c.id)}
                />
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
