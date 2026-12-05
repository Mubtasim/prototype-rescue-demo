import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { subDays } from "date-fns";
import { Pencil, Plus, Trash2, Users } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useIsAdmin } from "@/hooks/use-is-admin";
import { fromStudioInputValue, studioFormat, toStudioInputValue, zoneCity } from "@/lib/studio-time";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";

export const Route = createFileRoute("/_authenticated/admin")({
  head: () => ({
    meta: [
      { title: "Studio dashboard — Lumen Yoga" },
      { name: "description", content: "Manage Lumen Yoga classes, bookings and members." },
      { property: "og:title", content: "Studio dashboard — Lumen Yoga" },
      { property: "og:description", content: "Manage Lumen Yoga classes, bookings and members." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AdminPage,
});

type ClassRow = {
  id: string; name: string; instructor: string; starts_at: string;
  duration_minutes: number; capacity: number; description: string;
  bookings: { id: string; created_at: string; profiles: { full_name: string; email: string } | null }[];
};

function AdminPage() {
  const { data: isAdmin, isLoading } = useIsAdmin();
  if (isLoading) return <p className="text-muted-foreground">Loading…</p>;
  if (!isAdmin)
    return (
      <div className="rounded-2xl bg-muted p-8 text-center">
        <p>This page is only for the studio owner.</p>
        <Button asChild className="mt-4 rounded-full"><Link to="/schedule">Back to schedule</Link></Button>
      </div>
    );
  return (
    <div>
      <h1 className="text-3xl">Studio dashboard</h1>
      <Tabs defaultValue="classes" className="mt-5">
        <TabsList className="h-11 w-full rounded-full p-1 sm:w-auto">
          <TabsTrigger value="classes" className="rounded-full px-6">Classes</TabsTrigger>
          <TabsTrigger value="members" className="rounded-full px-6">Members</TabsTrigger>
        </TabsList>
        <TabsContent value="classes" className="mt-6"><ClassesAdmin /></TabsContent>
        <TabsContent value="members" className="mt-6"><MembersAdmin /></TabsContent>
      </Tabs>
    </div>
  );
}

function ClassesAdmin() {
  const qc = useQueryClient();
  const [editing, setEditing] = useState<ClassRow | "new" | null>(null);
  const [deleting, setDeleting] = useState<ClassRow | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const { data = [], isLoading } = useQuery({
    queryKey: ["admin-classes"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("classes")
        .select("id, name, instructor, starts_at, duration_minutes, capacity, description, bookings(id, created_at, profiles(full_name, email))")
        .gte("starts_at", subDays(new Date(), 7).toISOString())
        .order("starts_at");
      if (error) throw error;
      return data as ClassRow[];
    },
  });
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["admin-classes"] });
    qc.invalidateQueries({ queryKey: ["schedule"] });
  };
  const del = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("classes").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Class deleted"); setDeleting(null); refresh(); },
    onError: (e) => toast.error(e.message),
  });

  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">Upcoming classes and the last 7 days.</p>
        <Button className="rounded-full" onClick={() => setEditing("new")}><Plus className="h-4 w-4" /> Add class</Button>
      </div>
      <div className="mt-4 space-y-3">
        {isLoading && <p className="text-muted-foreground">Loading…</p>}
        {data.map((c) => (
          <div key={c.id} className="rounded-2xl border border-border/70 bg-card p-4 shadow-soft">
            <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3">
              <div className="min-w-0">
                <h3 className="truncate text-lg">{c.name}</h3>
                <p className="text-sm text-muted-foreground">
                  {studioFormat.full(new Date(c.starts_at))} · {c.duration_minutes} min · {c.instructor}
                </p>
              </div>
              <div className="flex shrink-0 gap-1">
                <Button size="icon" variant="ghost" aria-label="Edit class" onClick={() => setEditing(c)}><Pencil className="h-4 w-4" /></Button>
                <Button size="icon" variant="ghost" aria-label="Delete class" onClick={() => setDeleting(c)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
              </div>
            </div>
            <button
              onClick={() => setOpenId(openId === c.id ? null : c.id)}
              className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-accent px-3 py-1.5 text-sm text-accent-foreground"
            >
              <Users className="h-4 w-4" /> {c.bookings.length} / {c.capacity} booked
            </button>
            {openId === c.id && (
              <ul className="mt-3 divide-y divide-border rounded-xl bg-muted/60">
                {c.bookings.length === 0 && <li className="p-3 text-sm text-muted-foreground">No bookings yet.</li>}
                {c.bookings.map((b) => (
                  <li key={b.id} className="p-3 text-sm">
                    <span className="font-semibold">{b.profiles?.full_name || "Unnamed member"}</span>
                    <span className="block break-all text-muted-foreground">{b.profiles?.email}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ))}
      </div>
      <ClassForm
        key={editing === "new" ? "new" : editing?.id ?? "none"}
        open={editing !== null}
        initial={editing === "new" ? null : editing}
        onClose={() => setEditing(null)}
        onSaved={() => { setEditing(null); refresh(); }}
      />
      <AlertDialog open={deleting !== null} onOpenChange={(o) => !o && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {deleting?.name}?</AlertDialogTitle>
            <AlertDialogDescription>This also removes its {deleting?.bookings.length ?? 0} booking(s).</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction onClick={() => deleting && del.mutate(deleting.id)}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function ClassForm({ open, initial, onClose, onSaved }: {
  open: boolean; initial: ClassRow | null; onClose: () => void; onSaved: () => void;
}) {
  const [f, setF] = useState({
    name: initial?.name ?? "",
    instructor: initial?.instructor ?? "",
    starts_at: initial ? toStudioInputValue(initial.starts_at) : "",
    duration_minutes: String(initial?.duration_minutes ?? 60),
    capacity: String(initial?.capacity ?? 12),
    description: initial?.description ?? "",
  });
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    const row = {
      name: f.name.trim(),
      instructor: f.instructor.trim(),
      starts_at: fromStudioInputValue(f.starts_at),
      duration_minutes: Number(f.duration_minutes),
      capacity: Number(f.capacity),
      description: f.description.trim(),
    };
    const { error } = initial
      ? await supabase.from("classes").update(row).eq("id", initial.id)
      : await supabase.from("classes").insert(row);
    setBusy(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(initial ? "Class updated" : "Class added");
    onSaved();
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto rounded-2xl">
        <DialogHeader><DialogTitle>{initial ? "Edit class" : "Add a class"}</DialogTitle></DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-1.5"><Label htmlFor="c-name">Class name</Label><Input id="c-name" required value={f.name} onChange={set("name")} /></div>
          <div className="space-y-1.5"><Label htmlFor="c-inst">Instructor</Label><Input id="c-inst" required value={f.instructor} onChange={set("instructor")} /></div>
          <div className="space-y-1.5"><Label htmlFor="c-when">Date and time (studio time, {zoneCity()})</Label><Input id="c-when" type="datetime-local" required value={f.starts_at} onChange={set("starts_at")} /></div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5"><Label htmlFor="c-dur">Duration (min)</Label><Input id="c-dur" type="number" min={5} required value={f.duration_minutes} onChange={set("duration_minutes")} /></div>
            <div className="space-y-1.5"><Label htmlFor="c-cap">Capacity</Label><Input id="c-cap" type="number" min={1} required value={f.capacity} onChange={set("capacity")} /></div>
          </div>
          <div className="space-y-1.5"><Label htmlFor="c-desc">Short description</Label><Textarea id="c-desc" rows={3} value={f.description} onChange={set("description")} /></div>
          <Button type="submit" disabled={busy} className="h-11 w-full rounded-full">{busy ? "Saving…" : "Save class"}</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function MembersAdmin() {
  const { data = [], isLoading } = useQuery({
    queryKey: ["admin-members"],
    queryFn: async () => {
      const { data, error } = await supabase.from("profiles").select("id, full_name, email, created_at").order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });
  return (
    <div>
      <p className="text-sm text-muted-foreground">{data.length} members</p>
      <ul className="mt-3 divide-y divide-border rounded-2xl border border-border/70 bg-card shadow-soft">
        {isLoading && <li className="p-4 text-muted-foreground">Loading…</li>}
        {data.map((m) => (
          <li key={m.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 p-4">
            <div className="min-w-0">
              <p className="truncate font-semibold">{m.full_name || "Unnamed member"}</p>
              <p className="truncate text-sm text-muted-foreground">{m.email}</p>
            </div>
            <span className="shrink-0 text-xs text-muted-foreground">Joined {studioFormat.date(new Date(m.created_at))}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
