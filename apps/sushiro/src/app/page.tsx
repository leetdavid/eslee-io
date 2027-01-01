import { QueueGrid } from "@/components/queue-grid";

const website = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: "香港壽司郎籌號",
  alternateName: "Sushiro Hong Kong Queue",
  url: "https://sushiro.eslee.io",
};

export default function Home() {
  return (
    <>
      <script
        type="application/ld+json"
        // biome-ignore lint/security/noDangerouslySetInnerHtml: JSON-LD built from our own constants
        dangerouslySetInnerHTML={{ __html: JSON.stringify(website) }}
      />
      <QueueGrid />
    </>
  );
}
