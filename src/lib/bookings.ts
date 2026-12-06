import { supabase } from "@/integrations/supabase/client";

export async function cancelBooking(classId: string) {
  const { data: u } = await supabase.auth.getUser();
  if (!u.user) throw new Error("Please sign in");
  const { error } = await supabase.from("bookings").delete().eq("class_id", classId).eq("user_id", u.user.id);
  if (error) throw error;
}

export async function bookClass(classId: string) {
  const { error } = await supabase.rpc("book_class", { _class_id: classId });
  if (error) throw new Error(error.message);
}
