import { Lead, Title } from "@/components/ui";

export const Down = ({ isSignOut }: { isSignOut?: boolean }) => (
  <>
    <Title>This does not work right now</Title>
    <Lead>
      The fault is here, not with you. Try again in a few minutes.
      {isSignOut && " Until then you stay signed in at auth.eslee.io."}
    </Lead>
  </>
);
