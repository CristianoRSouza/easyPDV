import { logout } from "@/server/session/sessao";

export const dynamic = "force-dynamic";

export function POST() {
  return logout();
}
