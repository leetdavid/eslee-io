import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { AppSidebar } from "@/components/app-sidebar";
import { CommandMenu } from "@/components/command-menu";
import { SiteHeader } from "@/components/site-header";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { VoiceChatButton } from "@/components/voice-chat/voice-chat-button";
import { auth } from "@/server/auth";
import { TRPCReactProvider } from "@/trpc/react";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  // The middleware only looks for a cookie, and its session can be over.
  if (!(await auth.api.getSession({ headers: await headers() }))) redirect("/login");
  return (
    <TRPCReactProvider>
      <SidebarProvider
        style={
          {
            "--sidebar-width": "calc(var(--spacing) * 64)",
            "--header-height": "calc(var(--spacing) * 14)",
          } as React.CSSProperties
        }
      >
        <AppSidebar variant="inset" />
        <SidebarInset className="flex h-svh flex-1 flex-col overflow-hidden md:peer-data-[variant=inset]:h-[calc(100svh-theme(spacing.4))]">
          <SiteHeader />
          <main className="flex min-h-0 flex-1 flex-col overflow-hidden bg-background text-foreground">
            {children}
          </main>
        </SidebarInset>
      </SidebarProvider>
      <CommandMenu />
      <VoiceChatButton />
    </TRPCReactProvider>
  );
}
