/**
 * The apps that send people here to sign in. This list decides which addresses get them back:
 * to add an app, add it here, and give it the sign-in of `@eslee/auth`.
 */
const APPS = [
  {
    id: "even",
    name: "Even",
    note: "Split costs with a group",
    url: "https://even.eslee.io",
    localUrl: "http://localhost:3013",
  },
  {
    id: "yomi",
    name: "Yomi",
    note: "Learn Japanese by reading",
    url: "https://yomi.eslee.io",
    localUrl: "http://localhost:3003",
  },
];

export type App = { id: string; name: string; note: string; url: string; redirectUri: string };

/** Whether this server runs on a developer's machine, and so works with the apps that run there. */
export const isLocal = () => process.env.BETTER_AUTH_URL?.startsWith("http://localhost:") ?? false;

export function getApps(): App[] {
  return APPS.map(({ localUrl, url: liveUrl, ...app }) => {
    const url = isLocal() ? localUrl : liveUrl;
    return { ...app, url, redirectUri: `${url}/api/auth/callback/eslee` };
  });
}

export const findApp = (id: string | null | undefined) => getApps().find((app) => app.id === id);
