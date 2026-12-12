import { Suspense } from "react";
import { LoginForm } from "@/modules/sessao/components/LoginForm";

export const metadata = { title: "Entrar · EasyPDV" };

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}
