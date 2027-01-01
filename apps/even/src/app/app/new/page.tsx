import type { Metadata } from "next";
import { Sheet } from "@/components/frame";
import { NewGroupForm } from "@/components/new-group-form";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "New group" };

export default async function NewGroup() {
  await requireUser("/app/new");
  return (
    <Sheet title="New group" back={{ href: "/app", label: "Your groups" }}>
      <NewGroupForm />
    </Sheet>
  );
}
