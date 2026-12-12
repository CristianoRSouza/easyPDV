import { AlertTriangle, Clock, Loader2, RotateCcw, Undo2 } from "lucide-react";
import { Button } from "@/shared/ui/primitives/button";
import { formatReais } from "@/shared/format";
import type { RegistroTefPendente } from "../../lib/registro-pendente";

interface Props {
  registro: RegistroTefPendente;
  motivo: string | null;
  ocupado: boolean;
  pinpadConectado: boolean;
  onTentarDeNovo: () => void;
  onDesfazer: () => void;
  onResolverDepois: () => void;
}

/**
 * "Aprovado no cartão, pendente de registro" (decisoes.md item 7): o cliente foi cobrado e o
 * pagamento ainda não está na venda. O diálogo não fecha como sucesso; o operador registra de
 * novo (idempotente por NSU) ou desfaz no pinpad.
 */
export function PendenteRegistroPanel({ registro, motivo, ocupado, pinpadConectado, onTentarDeNovo, onDesfazer, onResolverDepois }: Props) {
  const r = registro.requisicao;
  return (
    <div className="space-y-4 rounded-xl border border-warning/40 bg-warning/10 p-5" role="alert" data-testid="pendente-registro">
      <div className="flex items-start gap-3">
        <AlertTriangle className="mt-0.5 h-6 w-6 shrink-0 text-warning" />
        <div className="space-y-1">
          <p className="font-heading text-lg font-semibold text-warning">Aprovado no cartão, pendente de registro</p>
          <p className="text-sm text-foreground/90">
            O valor de <strong>R$ {formatReais(r.valor)}</strong> foi aprovado no cartão (NSU <span className="font-mono">{registro.nsu}</span>
            {r.tef_cod_autorizacao ? <>, autorização <span className="font-mono">{String(r.tef_cod_autorizacao)}</span></> : null}), mas o pagamento ainda não foi gravado na venda.
          </p>
          {motivo && <p className="text-sm text-muted-foreground">Motivo: {motivo}</p>}
          <p className="text-sm text-muted-foreground">Não cobre de novo. Tente registrar de novo ou desfaça a transação no cartão.</p>
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <Button type="button" className="h-12 bg-success text-success-foreground hover:bg-success/90" disabled={ocupado} onClick={onTentarDeNovo}>
          {ocupado ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RotateCcw className="mr-2 h-4 w-4" />}
          Tentar registrar de novo
        </Button>
        <Button type="button" variant="destructive" className="h-12" disabled={ocupado || !pinpadConectado} onClick={onDesfazer}>
          <Undo2 className="mr-2 h-4 w-4" /> Desfazer no cartão
        </Button>
        <Button type="button" variant="outline" className="h-12" disabled={ocupado} onClick={onResolverDepois}>
          <Clock className="mr-2 h-4 w-4" /> Resolver depois
        </Button>
      </div>
    </div>
  );
}
