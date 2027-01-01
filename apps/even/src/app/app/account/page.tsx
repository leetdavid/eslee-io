import type { Metadata } from "next";
import { AccountForm } from "@/components/account-form";
import { Sheet } from "@/components/frame";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Account" };

export default async function Account() {
  const user = await requireUser("/app/account");
  return (
    <Sheet title="Account" back={{ href: "/app", label: "Your groups" }}>
      <AccountForm name={user.name} email={user.email} />
    </Sheet>
  );
}
