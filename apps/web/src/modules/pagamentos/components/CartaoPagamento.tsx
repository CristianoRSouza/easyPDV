"use client";

import { useState, type ReactNode } from "react";
import { Banknote, Building2, ChevronDown, CreditCard, FileText, Hash, Pencil, QrCode, Trash2, Truck, User, Wallet } from "lucide-react";
import { formatCentavos, formatReais } from "@/shared/format";
import { Button } from "@/shared/ui/primitives/button";
import { cn } from "@/shared/ui/cn";
import { formatarDataBR } from "../lib/datas";
import { ehDelivery, type Pagamento, type TipoPagamento } from "../lib/mapear-pagamento";

const ICONE: Record<TipoPagamento, typeof Banknote> = { dinheiro: Banknote, cartao: CreditCard, pix: QrCode, outro: Wallet };
const BORDA: Record<TipoPagamento, string> = {
  dinheiro: "border-l-success",
  cartao: "border-l-primary",
  pix: "border-l-info",
  outro: "border-l-warning",
};

interface CartaoPagamentoProps {
  pagamento: Pagamento;
  /** Dentro de um grupo de parcelas a lixeira fica no grupo. */
  mostrarExcluir?: boolean;
  onEditar?: (p: Pagamento) => void;
  onExcluir?: (p: Pagamento) => void;
}

/** Cartão de uma parcela: forma, valor, item/parcela e detalhes (documento, banco, cheque, cartão, delivery). */
export function CartaoPagamento({ pagamento: p, mostrarExcluir = true, onEditar, onExcluir }: CartaoPagamentoProps) {
  const [aberto, setAberto] = useState(false);
  const Icone = ICONE[p.tipo];
  const temDetalhes =
    p.tipo !== "dinheiro" &&
    !!(p.numeroDocumento || p.codigoAReceber || p.nossoNumero || p.dataVencimento || p.banco.codigoBanco || p.cheque || p.tef.nsu || p.tef.autorizacao || p.tef.operadora || p.delivery);

  return (
    <div className={cn("flex flex-col gap-3 rounded-xl border border-border border-l-4 bg-card p-4 transition-shadow hover:shadow-lg", BORDA[p.tipo])} data-testid="cartao-pagamento">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <div className="flex-shrink-0 rounded-xl bg-primary/10 p-3">
            <Icone className="h-5 w-5 text-primary" />
          </div>
          <div className="min-w-0">
            <h4 className="truncate text-xs font-semibold uppercase tracking-wider text-muted-foreground">{p.descricao}</h4>
            <p className="font-heading text-2xl font-bold">R$ {formatCentavos(p.valorCentavos)}</p>
          </div>
        </div>
        <div className="flex gap-1">
          {onEditar && (
            <Button variant="ghost" size="icon" className="h-9 w-9 text-muted-foreground hover:bg-primary/15 hover:text-primary" aria-label={`Editar ${p.descricao}`} onClick={() => onEditar(p)}>
              <Pencil className="h-4 w-4" />
            </Button>
          )}
          {mostrarExcluir && onExcluir && (
            <Button variant="ghost" size="icon" className="h-9 w-9 text-muted-foreground hover:bg-destructive/15 hover:text-destructive" aria-label={`Excluir ${p.descricao}`} onClick={() => onExcluir(p)}>
              <Trash2 className="h-4 w-4" />
            </Button>
          )}
        </div>
      </div>

      <div className="flex flex-wrap gap-2 text-xs">
        {p.itemFormaPagto > 0 && <Selo>Item #{p.itemFormaPagto}</Selo>}
        {p.strParcela && p.tipo !== "dinheiro" && <Selo>Parcela {p.strParcela}</Selo>}
        {p.dataVencimento && p.tipo !== "dinheiro" && <Selo>Venc. {formatarDataBR(p.dataVencimento)}</Selo>}
      </div>

      {temDetalhes && (
        <div>
          <button type="button" className="flex w-full items-center justify-between rounded-md px-1 py-1 text-xs font-medium text-muted-foreground hover:text-foreground" aria-expanded={aberto} onClick={() => setAberto((v) => !v)}>
            Detalhes
            <ChevronDown className={cn("h-4 w-4 transition-transform", aberto && "rotate-180")} />
          </button>
          {aberto && <DetalhesPagamento p={p} />}
        </div>
      )}
    </div>
  );
}

function Selo({ children }: { children: ReactNode }) {
  return <span className="inline-flex items-center gap-1 rounded-lg border border-primary/30 bg-primary/10 px-2.5 py-1 font-semibold text-primary">{children}</span>;
}

function Linha({ rotulo, valor }: { rotulo: string; valor: ReactNode }) {
  return (
    <div className="flex justify-between gap-3">
      <span className="text-muted-foreground">{rotulo}</span>
      <span className="truncate font-semibold">{valor}</span>
    </div>
  );
}

function Bloco({ titulo, icone: Icone, children }: { titulo: string; icone: typeof Hash; children: ReactNode }) {
  return (
    <div className="space-y-1 rounded-lg border border-border bg-background/40 p-3">
      <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
        <Icone className="h-3 w-3" /> {titulo}
      </div>
      {children}
    </div>
  );
}

function DetalhesPagamento({ p }: { p: Pagamento }) {
  const d = p.delivery;
  return (
    <div className="mt-2 space-y-2 text-xs">
      {(p.numeroDocumento || p.codigoAReceber || p.nossoNumero) && (
        <Bloco titulo="Documento" icone={FileText}>
          {p.numeroDocumento && <Linha rotulo="Nº documento" valor={`${p.numeroDocumento}${p.numeroDocumentoDigito ? `-${p.numeroDocumentoDigito}` : ""}`} />}
          {p.codigoAReceber && <Linha rotulo="A receber" valor={p.codigoAReceber} />}
          {p.nossoNumero && <Linha rotulo="Nosso número" valor={p.nossoNumero} />}
          <Linha rotulo="Prazo" valor={`${p.prazo} dia(s)`} />
        </Bloco>
      )}
      {p.banco.codigoBanco && (
        <Bloco titulo="Banco" icone={Building2}>
          <Linha rotulo={p.banco.codigoBanco} valor={p.banco.nome} />
          {(p.banco.agencia || p.banco.conta) && <Linha rotulo="Ag. / Conta" valor={`${p.banco.agencia} / ${p.banco.conta}`} />}
        </Bloco>
      )}
      {(p.tef.adquirente || p.tef.operadora || p.tef.descricaoDCP || p.tef.nsu || p.tef.autorizacao) && (
        <Bloco titulo="Cartão" icone={CreditCard}>
          {p.tef.adquirente && <Linha rotulo="Adquirente" valor={p.tef.adquirente} />}
          {p.tef.operadora && <Linha rotulo="Bandeira" valor={p.tef.operadora} />}
          {p.tef.descricaoDCP && <Linha rotulo="Tipo" valor={p.tef.descricaoDCP} />}
          {p.tef.nsu && <Linha rotulo="NSU" valor={p.tef.nsu} />}
          {p.tef.autorizacao && <Linha rotulo="Autorização" valor={p.tef.autorizacao} />}
        </Bloco>
      )}
      {p.cheque && (
        <Bloco titulo="Dono do cheque" icone={User}>
          <Linha rotulo={p.cheque.codigoDono} valor={p.cheque.nomeDono} />
        </Bloco>
      )}
      {ehDelivery(p.codigoForma) && d && (
        <Bloco titulo="Delivery" icone={Truck}>
          {d.Cliente?.NomeCliente && <Linha rotulo="Cliente" valor={d.Cliente.NomeCliente} />}
          {d.Cliente?.Endereco && <Linha rotulo="Endereço" valor={`${d.Cliente.Endereco}, ${d.Cliente.Numero} - ${d.Cliente.Bairro}`} />}
          {d.NomeMotoboy && <Linha rotulo="Motoboy" valor={d.NomeMotoboy} />}
          {d.FormaPagtoTexto && <Linha rotulo="Pagamento" valor={d.FormaPagtoTexto} />}
          {d.ValorParaTroco > 0 && <Linha rotulo="Troco para" valor={`R$ ${formatReais(d.ValorParaTroco)}`} />}
          {d.TotalFrete > 0 && <Linha rotulo="Frete" valor={`R$ ${formatReais(d.TotalFrete)}`} />}
          {d.StatusTexto && <Linha rotulo="Status" valor={d.StatusTexto} />}
          {d.Observacao && <Linha rotulo="Obs." valor={d.Observacao} />}
        </Bloco>
      )}
    </div>
  );
}
