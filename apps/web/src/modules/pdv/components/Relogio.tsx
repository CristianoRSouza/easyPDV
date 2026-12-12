"use client";

import { useEffect, useState } from "react";

const DATA = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric" });
const HORA = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false });

/** Data e hora de Brasília, atualizadas a cada segundo. Vazio até montar (evita diferença de hidratação). */
export function useRelogio() {
  const [agora, setAgora] = useState<Date | null>(null);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- primeira leitura do relógio só no navegador
    setAgora(new Date());
    const timer = window.setInterval(() => setAgora(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  return { data: agora ? DATA.format(agora) : "--/--/----", hora: agora ? HORA.format(agora) : "--:--:--" };
}
