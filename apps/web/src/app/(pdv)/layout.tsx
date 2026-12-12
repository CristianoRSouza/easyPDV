import type { ReactNode } from "react";
import { PdvShell } from "@/modules/pdv/components/PdvShell";

export const dynamic = "force-dynamic";

export default function PdvLayout({ children }: { children: ReactNode }) {
  return <PdvShell>{children}</PdvShell>;
}
