import type { Metadata } from "next";
import { QueueMap } from "@/components/queue-map";

export const metadata: Metadata = {
  title: "地圖 | Sushiro HK",
  description:
    "香港壽司郎分店地圖，附即時輪候時間。Live Sushiro Hong Kong queue times, branch by branch on a map.",
};

export default function MapPage() {
  return <QueueMap />;
}
