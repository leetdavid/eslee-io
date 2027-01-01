import { Message } from "@/components/frame";
import { ButtonLink } from "@/components/ui";

export default function NotFound() {
  return (
    <main className="mx-auto w-full max-w-[520px] px-5 py-24">
      <Message
        title="There is no page here"
        text="Check the address, or start from the front page."
      >
        <ButtonLink href="/">Open Even</ButtonLink>
      </Message>
    </main>
  );
}
