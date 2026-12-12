import { formatCentavos } from "@/shared/format";

interface Props {
  valorCentavos: number;
  transacionadoCentavos: number;
  pendenteCentavos: number;
  trocoCentavos: number;
}

/** Valor do cartão / transacionado / pendente / troco (CartaoTEFDialog.tsx legado). */
export function ResumoValoresTEF({ valorCentavos, transacionadoCentavos, pendenteCentavos, trocoCentavos }: Props) {
  const itens = [
    { rotulo: "Valor do cartão", valor: valorCentavos, cor: "" },
    { rotulo: "Vlr transacionado", valor: transacionadoCentavos, cor: "" },
    { rotulo: "Valor pendente", valor: pendenteCentavos, cor: "text-warning" },
    { rotulo: "Valor do troco", valor: trocoCentavos, cor: "" },
  ];
  return (
    <div className="grid grid-cols-4 gap-4 rounded-xl border border-border bg-background/40 p-4 text-center">
      {itens.map((i) => (
        <div key={i.rotulo} className="space-y-1">
          <div className="text-[10px] uppercase tracking-wider text-muted-foreground">{i.rotulo}</div>
          <div className={`text-lg font-semibold ${i.cor}`}>{formatCentavos(i.valor)}</div>
        </div>
      ))}
    </div>
  );
}
