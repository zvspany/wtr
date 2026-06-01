import type { Metadata } from "next";
import { HydroPage } from "@/components/hydro/hydro-page";

export const metadata: Metadata = { title: "Hydro" };

export default function Page() {
  return <HydroPage />;
}
