import { getApps } from "@/lib/apps";

export function AppList() {
  return (
    <nav aria-label="Apps" className="mt-7 border-line border-t">
      {getApps().map((app) => (
        <a
          key={app.id}
          href={app.url}
          className="flex min-h-17 items-center justify-between border-line border-b hover:opacity-70"
        >
          <span>
            <span className="block font-semibold leading-snug">{app.name}</span>
            <span className="block text-muted text-sm">{app.note}</span>
          </span>
          <svg
            viewBox="0 0 24 24"
            aria-hidden="true"
            className="size-5 fill-none stroke-2 stroke-current"
          >
            <path d="m9 18 6-6-6-6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </a>
      ))}
    </nav>
  );
}
