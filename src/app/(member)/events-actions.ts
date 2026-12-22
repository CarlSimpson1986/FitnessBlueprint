"use server";

import { requireProfile } from "@/lib/auth";
import { hasActiveMembership } from "@/lib/coach-ted/access";
import { eventTooLong } from "@/lib/events";

import { userFacingError } from "@/lib/user-facing-error";
export type ActionResult = { error?: string };

/** unique(event_id, member_id) makes a duplicate click harmless. */
export async function expressInterest(eventId: string): Promise<ActionResult> {
  const { supabase, user } = await requireProfile();

  const { error } = await supabase
    .from("event_interests")
    .insert({ event_id: eventId, member_id: user.id });

  if (error && error.code !== "23505") {
    return { error: userFacingError(error) };
  }

  return {};
}

/**
 * Takes the member off an event they'd joined. "event_interests: delete"
 * (0074) limits it to their own row. RLS hides rows it won't delete rather
 * than erroring, so check one actually went.
 */
export async function leaveEvent(eventId: string): Promise<ActionResult> {
  const { supabase, user } = await requireProfile();

  const { data, error } = await supabase
    .from("event_interests")
    .delete()
    .eq("event_id", eventId)
    .eq("member_id", user.id)
    .select("id");

  if (error) return { error: userFacingError(error) };
  if (!data?.length) return { error: "Couldn't take you off this event. Refresh and try again." };
  return {};
}

export async function postMemberEvent(input: {
  title: string;
  eventDate: string;
  location: string;
  description: string;
}): Promise<ActionResult> {
  const { supabase, user } = await requireProfile();

  const title = input.title.trim();
  if (!title) {
    return { error: "Give your event a title." };
  }
  // Same rule as "events: create" (0067), checked first for a clear message.
  if (!(await hasActiveMembership(supabase, user.id))) {
    return { error: "Only members with an active plan can post events." };
  }
  const tooLong = eventTooLong(title, input.description, input.location);
  if (tooLong) return { error: tooLong };

  const { error } = await supabase.from("events").insert({
    title,
    description: input.description.trim() || null,
    event_type: "member_posted",
    event_date: input.eventDate || null,
    location: input.location.trim() || null,
    created_by: user.id,
  });

  if (error) {
    return { error: userFacingError(error) };
  }

  return {};
}
