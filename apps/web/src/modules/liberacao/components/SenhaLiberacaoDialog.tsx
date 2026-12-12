"use client";

// CONTRATO DE INTEGRAÇÃO (docs/web-integracao.md) — dono: WEB-1.
// Autocontido: faz /operador/ultimoacesso → /operador/pedirsenha → /operador/validarsenha
// (inclusive dupla liberação) e só chama onLiberado com o id_liberacao devolvido pela API.
import { useEffect, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, Eye, EyeOff, KeyRound, Loader2, Lock, ShieldCheck, User, X } from "lucide-react";
import { Button } from "@/shared/ui/primitives/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/shared/ui/primitives/dialog";
import { Input } from "@/shared/ui/primitives/input";
import { TecladoNumerico } from "@/shared/ui/TecladoNumerico";
import { cn } from "@/shared/ui/cn";
import { useFluxoLiberacao } from "../hooks/use-fluxo-liberacao";

export interface SenhaLiberacaoDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** 26 crédito, 30 cancelar venda, 31 estornar item, 32 desconto acima do teto (docs/banco.md). */
  codigoOperacao: number;
  mensagem: string;
  observacao?: string;
  n_controlecaixa?: number;
  n_codigocupom?: number;
  onLiberado: (r: { idLiberacao: number | null; codigoOperadorLiberou: number }) => void;
}

type Campo = "codigo" | "senha";

/** Porta do `SenhaLiberacaoDialog.tsx` legado (operador + senha, teclado de toque, dupla liberação). */
export function SenhaLiberacaoDialog(props: SenhaLiberacaoDialogProps) {
  const { open, onOpenChange, mensagem, observacao } = props;
  const fluxo = useFluxoLiberacao(props);
  const pronto = fluxo.fase === "ultimoacesso" || fluxo.fase === "operacao";
  const titulo = fluxo.fase === "ultimoacesso" ? "Confirme sua senha" : fluxo.dados?.str_descr_nivel_acesso || "Liberação por senha";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl gap-0 overflow-hidden border-border bg-card p-0">
        <div className="flex items-start justify-between border-b border-border bg-gradient-to-r from-primary/10 to-transparent px-6 pb-4 pt-6">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-primary/30 bg-primary/15">
              <ShieldCheck className="h-6 w-6 text-primary" />
            </div>
            <div>
              <DialogTitle className="font-heading text-xl">{titulo}</DialogTitle>
              <DialogDescription>{fluxo.dados?.mensagem || mensagem || "Autenticação necessária para continuar"}</DialogDescription>
            </div>
          </div>
          {fluxo.dados?.codigo_nivel_acesso ? (
            <div className="pr-6 text-right">
              <div className="text-xs uppercase tracking-wider text-muted-foreground">Nível de acesso</div>
              <div className="font-heading text-2xl font-bold text-warning">{fluxo.dados.codigo_nivel_acesso}</div>
            </div>
          ) : null}
        </div>

        {fluxo.fase === "carregando" && (
          <div className="flex items-center justify-center py-16" aria-label="Verificando liberação">
            <Loader2 className="h-10 w-10 animate-spin text-primary" />
          </div>
        )}

        {fluxo.fase === "erro" && (
          <div className="space-y-4 p-8 text-center">
            <AlertTriangle className="mx-auto h-10 w-10 text-destructive" />
            <p className="text-sm text-muted-foreground" role="alert">
              {fluxo.erroFatal}
            </p>
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              Fechar
            </Button>
          </div>
        )}

        {pronto && (
          <FormularioLiberacao
            key={`${fluxo.fase}-${fluxo.etapa}`}
            fluxo={fluxo}
            observacao={observacao}
            onCancelar={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

type Fluxo = ReturnType<typeof useFluxoLiberacao>;

/**
 * Operador + senha de uma fase/etapa. Montado de novo (por `key`) a cada fase e etapa, então
 * os campos começam limpos sem efeito de reset.
 */
function FormularioLiberacao({ fluxo, observacao, onCancelar }: { fluxo: Fluxo; observacao?: string; onCancelar: () => void }) {
  const [codigo, setCodigo] = useState("");
  const [senha, setSenha] = useState("");
  const [campo, setCampo] = useState<Campo>("codigo");
  const [verSenha, setVerSenha] = useState(false);
  const codigoRef = useRef<HTMLInputElement>(null);
  const senhaRef = useRef<HTMLInputElement>(null);

  const operadores = fluxo.dados?.operadores ?? [];
  const operador = operadores.find((o) => String(o.n_codigooperador) === codigo);
  const podeConfirmar = !!operador && senha !== "" && !fluxo.validando;

  const focar = (c: Campo) => {
    setCampo(c);
    setTimeout(() => (c === "codigo" ? codigoRef : senhaRef).current?.focus(), 0);
  };

  useEffect(() => {
    codigoRef.current?.focus();
  }, []);

  const confirmar = async () => {
    if (!podeConfirmar) return;
    const ok = await fluxo.confirmar(codigo, senha);
    if (!ok) {
      setSenha("");
      focar(operador ? "senha" : "codigo");
    }
  };

  const escolher = (cod: number) => {
    setCodigo(String(cod));
    fluxo.setErro("");
    focar("senha");
  };

  const tecla = (t: string) => (campo === "codigo" ? setCodigo((v) => v + t) : setSenha((v) => v + t));
  const apagarTecla = () => (campo === "codigo" ? setCodigo((v) => v.slice(0, -1)) : setSenha((v) => v.slice(0, -1)));
  const limpar = () => (campo === "codigo" ? setCodigo("") : setSenha(""));

  const dupla = fluxo.fase === "operacao" && fluxo.dados?.ativaduplliberacao === "S";
  const aviso = fluxo.erro
    ? { tom: "destructive" as const, texto: fluxo.erro }
    : codigo && !operador
      ? { tom: "destructive" as const, texto: `Operador ${codigo} não está na lista de liberadores desta operação.` }
      : fluxo.primeira
        ? {
            tom: "success" as const,
            texto: `1ª etapa OK: ${fluxo.primeira.codigo} - ${fluxo.primeira.nome}. Informe um operador diferente.`,
          }
        : fluxo.dados?.observacao_senha || observacao
          ? { tom: "warning" as const, texto: fluxo.dados?.observacao_senha || observacao || "" }
          : null;

  return (
    <div className="space-y-4 p-6">
      {dupla && (
        <div className="flex items-center justify-center gap-2" aria-label={`Etapa ${fluxo.etapa} de 2`}>
          <PassoEtapa ativo icone={fluxo.etapa > 1 ? CheckCircle2 : User} />
          <div className={cn("h-1 w-16 rounded", fluxo.etapa >= 2 ? "bg-primary" : "bg-border")} />
          <PassoEtapa ativo={fluxo.etapa >= 2} icone={Lock} />
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 rounded-xl border border-border bg-background/40 p-3 text-center md:grid-cols-4">
        <Info rotulo="Operador" valor={codigo || "—"} />
        <Info rotulo="Nome" valor={operador?.str_nome ?? "—"} />
        <Info
          rotulo="Status"
          valor={operador ? "Autorizado" : codigo ? "Não autorizado" : "—"}
          className={operador ? "text-success" : codigo ? "text-destructive" : undefined}
        />
        <Info rotulo="Etapa" valor={`${fluxo.etapa}ª etapa`} className="text-warning" />
      </div>

      {aviso && (
        <div
          role={aviso.tom === "destructive" ? "alert" : undefined}
          className={cn(
            "flex items-center gap-2 rounded-lg border p-3 text-sm",
            aviso.tom === "destructive" && "border-destructive/40 bg-destructive/10 text-destructive",
            aviso.tom === "success" && "border-success/40 bg-success/10 text-success",
            aviso.tom === "warning" && "border-warning/40 bg-warning/10 text-warning",
          )}
        >
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span className="whitespace-pre-line">{aviso.texto}</span>
        </div>
      )}

      <div className="grid gap-6 md:grid-cols-2">
        <div className="space-y-3">
          <div>
            <p className="mb-1.5 text-xs uppercase tracking-wider text-muted-foreground">Liberadores</p>
            <div className="flex max-h-28 flex-wrap gap-2 overflow-y-auto">
              {operadores.map((o) => (
                <Button
                  key={o.n_codigooperador}
                  type="button"
                  size="sm"
                  variant={String(o.n_codigooperador) === codigo ? "default" : "outline"}
                  onClick={() => escolher(o.n_codigooperador)}
                >
                  <span className="font-mono">{o.n_codigooperador}</span> {o.str_nome}
                </Button>
              ))}
            </div>
          </div>
          <label className="block">
            <span className="mb-1.5 block text-xs uppercase tracking-wider text-muted-foreground">Código do operador</span>
            <Input
              ref={codigoRef}
              value={codigo}
              inputMode="numeric"
              autoComplete="off"
              onFocus={() => setCampo("codigo")}
              onChange={(e) => {
                setCodigo(e.target.value.replace(/\D/g, ""));
                fluxo.setErro("");
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && operador) {
                  e.preventDefault();
                  focar("senha");
                }
              }}
              className={cn("h-12 font-mono text-lg", campo === "codigo" && "ring-2 ring-warning/50")}
            />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-xs uppercase tracking-wider text-muted-foreground">Senha</span>
            <div className="relative">
              <Input
                ref={senhaRef}
                type={verSenha ? "text" : "password"}
                value={senha}
                autoComplete="new-password"
                disabled={!operador}
                placeholder={operador ? "Digite a senha" : "Escolha o operador primeiro"}
                onFocus={() => setCampo("senha")}
                onChange={(e) => setSenha(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    void confirmar();
                  }
                }}
                className={cn("h-12 pr-12 text-lg", campo === "senha" && "ring-2 ring-warning/50")}
              />
              {operador && (
                <button
                  type="button"
                  aria-label={verSenha ? "Ocultar senha" : "Mostrar senha"}
                  onClick={() => setVerSenha((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  {verSenha ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                </button>
              )}
            </div>
          </label>
          <div className="grid grid-cols-2 gap-3 pt-1">
            <Button type="button" variant="outline" className="h-12" onClick={onCancelar}>
              <X className="h-4 w-4" /> Cancela
            </Button>
            <Button
              type="button"
              className="h-12 bg-success text-success-foreground hover:bg-success/90"
              disabled={!podeConfirmar}
              onClick={() => void confirmar()}
            >
              {fluxo.validando ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
              {fluxo.etapa === 2 ? "Confirma 2ª" : "Confirma"}
            </Button>
          </div>
        </div>

        <div className="space-y-3 rounded-xl border border-border bg-background/40 p-4">
          <TecladoNumerico onTecla={tecla} onApagar={apagarTecla} onLimpar={limpar} disabled={fluxo.validando} />
          <div className="grid grid-cols-2 gap-2">
            <Button type="button" variant={campo === "codigo" ? "default" : "outline"} className="h-11" onClick={() => focar("codigo")}>
              <User className="h-4 w-4" /> Código
            </Button>
            <Button
              type="button"
              variant={campo === "senha" ? "default" : "outline"}
              className="h-11"
              disabled={!operador}
              onClick={() => focar("senha")}
            >
              <KeyRound className="h-4 w-4" /> Senha
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

function PassoEtapa({ ativo, icone: Icone }: { ativo: boolean; icone: typeof User }) {
  return (
    <div
      className={cn(
        "flex h-10 w-10 items-center justify-center rounded-full",
        ativo ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground",
      )}
    >
      <Icone className="h-5 w-5" />
    </div>
  );
}

function Info({ rotulo, valor, className }: { rotulo: string; valor: string; className?: string }) {
  return (
    <div className="min-w-0">
      <p className="text-[10px] uppercase tracking-wider text-muted-foreground">{rotulo}</p>
      <p className={cn("truncate text-sm font-semibold", className)}>{valor}</p>
    </div>
  );
}
