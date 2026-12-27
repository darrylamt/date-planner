import { adminDataClient } from "@/lib/adminAuth";
import { EventForm } from "@/components/admin/EventForm";

export const dynamic = "force-dynamic";

export default async function NewEventPage() {
  const db = await adminDataClient(["events"]);
  const { data: areas } = await db.from("areas").select("id, name").order("name");
  return (
    <>
      <h1 className="mb-5">Add an event</h1>
      <EventForm areas={(areas ?? []) as { id: string; name: string }[]} />
    </>
  );
}
