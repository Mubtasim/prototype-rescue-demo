import { Clock, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { isFull, spotsLeft } from "@/lib/schedule";
import { studioFormat } from "@/lib/studio-time";

type Props = {
  name: string;
  instructor: string;
  startsAt: string;
  duration: number;
  description?: string;
  capacity?: number;
  booked?: number;
  isBooked?: boolean;
  busy?: boolean;
  onBook?: () => void;
  onCancel?: () => void;
};

export function ClassCard(p: Props) {
  const start = new Date(p.startsAt);
  const past = start.getTime() <= Date.now();
  const full = p.capacity !== undefined && p.booked !== undefined && isFull(p.capacity, p.booked);
  const left = p.capacity !== undefined && p.booked !== undefined ? spotsLeft(p.capacity, p.booked) : null;

  return (
    <div className="rounded-2xl border border-border/70 bg-card p-4 shadow-soft">
      <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-4">
        <div className="flex w-16 flex-col items-center justify-center rounded-xl bg-accent py-2 text-accent-foreground">
          <span className="text-lg font-bold leading-none">{studioFormat.time(start)}</span>
          <span className="mt-1 text-[11px] uppercase tracking-wide">{studioFormat.weekdayShort(start)}</span>
        </div>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="truncate text-lg">{p.name}</h3>
            {p.isBooked && <Badge className="rounded-full">Booked</Badge>}
          </div>
          <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
            <span className="inline-flex items-center gap-1"><User className="h-3.5 w-3.5" />{p.instructor}</span>
            <span className="inline-flex items-center gap-1"><Clock className="h-3.5 w-3.5" />{p.duration} min</span>
            <span>{studioFormat.dayMonth(start)}</span>
          </div>
          {p.description ? <p className="mt-2 text-sm text-muted-foreground">{p.description}</p> : null}
        </div>
      </div>
      {(p.onBook || p.onCancel) && (
        <div className="mt-4 flex items-center justify-between gap-3">
          <span className={`text-sm ${full ? "text-destructive" : "text-muted-foreground"}`}>
            {left === null ? "" : full ? "Full" : `${left} ${left === 1 ? "spot" : "spots"} left`}
          </span>
          {p.isBooked ? (
            <Button variant="outline" className="h-10 rounded-full px-5" disabled={p.busy || past} onClick={p.onCancel}>
              Cancel booking
            </Button>
          ) : full ? (
            <Button disabled className="h-10 rounded-full px-5">Full</Button>
          ) : (
            <Button className="h-10 rounded-full px-6" disabled={p.busy || past} onClick={p.onBook}>
              {past ? "Started" : "Book"}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
