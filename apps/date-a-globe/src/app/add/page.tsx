import type { Metadata } from "next";
import { AddFlow } from "@/components/add/add-flow";

export const metadata: Metadata = {
  title: "Add an event",
  description:
    "Know a country, name or border that changed on maps? Send it in and help date more globes.",
};

export default function AddPage() {
  return <AddFlow />;
}
