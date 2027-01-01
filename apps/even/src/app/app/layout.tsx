import type { Metadata } from "next";
import { Toaster } from "sonner";
import { Header } from "@/components/frame";
import { currentUser } from "@/server/session";
import { ApiProvider } from "@/trpc/react";

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  // Every page asks people to sign in itself, because only the page knows where to come back to.
  const user = await currentUser();
  return (
    <ApiProvider>
      {user && <Header name={user.name} />}
      {children}
      <Toaster
        position="bottom-center"
        // Above the main button of a phone screen.
        mobileOffset={{ bottom: 92 }}
        toastOptions={{
          unstyled: true,
          classNames: {
            toast:
              "flex w-full items-center justify-between gap-4 rounded-control bg-print px-4 py-3 font-sans text-base text-white",
            actionButton: "min-h-8 font-semibold underline underline-offset-4",
          },
        }}
      />
    </ApiProvider>
  );
}
