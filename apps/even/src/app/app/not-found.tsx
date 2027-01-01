import { Message, Sheet } from "@/components/frame";
import { ButtonLink } from "@/components/ui";

/** The same words for a group or expense that is gone and for one that is somebody else's. */
export default function AppNotFound() {
  return (
    <Sheet title="Even" back={{ href: "/app", label: "Your groups" }}>
      <div className="pt-9">
        <Message
          title="You cannot open this"
          text="It was deleted, or this account is not in the group. Ask someone in the group for the invite link."
        >
          <ButtonLink href="/app">Your groups</ButtonLink>
        </Message>
      </div>
    </Sheet>
  );
}
