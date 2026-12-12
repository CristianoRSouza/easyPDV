"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowLeft, Hash, Loader2, Lock, MonitorCog } from "lucide-react";
import { Button } from "@/shared/ui/primitives/button";
import { Input } from "@/shared/ui/primitives/input";
import { Label } from "@/shared/ui/primitives/label";
import { TecladoNumerico } from "@/shared/ui/TecladoNumerico";
import { ApiError } from "@/shared/http/api-error";
import { ConfigurarTerminalDialog } from "@/modules/terminal/components/ConfigurarTerminalDialog";
import { useTerminal } from "@/modules/terminal/hooks/use-terminal";
import { buscarUsuario, entrar } from "../api/sessao-api";
import { LoginPageShell } from "./LoginPageShell";

interface Operador {
  codigoOperador: number;
  nomeOperador: string;
  foto: string;
}

const iniciais = (nome: string) =>
  nome
    .split(" ")
    .filter(Boolean)
    .map((n) => n[0])
    .join("")
    .slice(0, 2)
    .toUpperCase() || "??";

const mensagemDeFalha = (error: unknown, padrao: string) => (error instanceof ApiError ? error.message : padrao);

/**
 * Fluxo do `pages/Login.tsx` legado: (1) código do operador → `GET /auth/usuario/:codigo`,
 * (2) senha → login. Diferenças de propósito: o erro da API aparece (o legado engolia
 * `success:false`), o terminal configurado vai junto e o token fica no servidor.
 */
export function LoginForm() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const expired = useSearchParams()?.get("expired") === "1";
  const { terminal, carregado, salvar } = useTerminal();
  const [configurando, setConfigurando] = useState(false);
  const [etapa, setEtapa] = useState<1 | 2>(1);
  const [codigo, setCodigo] = useState("");
  const [senha, setSenha] = useState("");
  const [operador, setOperador] = useState<Operador | null>(null);
  const [carregando, setCarregando] = useState(false);
  const codigoRef = useRef<HTMLInputElement>(null);
  const senhaRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (expired) toast.error("Sua sessão expirou. Entre de novo.");
  }, [expired]);

  useEffect(() => {
    (etapa === 1 ? codigoRef : senhaRef).current?.focus();
  }, [etapa]);

  const precisaTerminal = carregado && !terminal;

  const verificarUsuario = async (event: FormEvent) => {
    event.preventDefault();
    if (!codigo.trim()) {
      toast.error("Digite o código do usuário.");
      return;
    }
    setCarregando(true);
    try {
      const resposta = await buscarUsuario(codigo);
      if (resposta?.success) {
        setOperador({ codigoOperador: resposta.codigoOperador, nomeOperador: resposta.nomeOperador, foto: resposta.foto ?? "" });
        setEtapa(2);
      } else {
        toast.error(resposta?.erro || "Usuário não encontrado.");
      }
    } catch (error) {
      toast.error(mensagemDeFalha(error, "Erro ao verificar usuário."));
    } finally {
      setCarregando(false);
    }
  };

  const validarSenha = async (event: FormEvent) => {
    event.preventDefault();
    if (!operador) return;
    if (!senha) {
      toast.error("Digite a senha.");
      return;
    }
    if (!terminal) {
      setConfigurando(true);
      return;
    }
    setCarregando(true);
    try {
      const resposta = await entrar({ codigoOperador: operador.codigoOperador, senha, codigoTerminal: terminal });
      if (resposta.success) {
        // Nada do operador anterior desta aba pode aparecer para quem acabou de entrar.
        queryClient.clear();
        toast.success(`Bem-vindo, ${resposta.operador?.nomeOperador ?? operador.nomeOperador}!`);
        router.replace("/");
        return;
      }
      toast.error(resposta.erro ?? "Senha inválida.");
    } catch (error) {
      toast.error(mensagemDeFalha(error, "Erro ao validar a senha."));
    } finally {
      setSenha("");
      setCarregando(false);
    }
  };

  const voltar = () => {
    setEtapa(1);
    setSenha("");
    setOperador(null);
  };

  const setCampo = etapa === 1 ? setCodigo : setSenha;

  const badgeTerminal = (
    <button
      type="button"
      onClick={() => setConfigurando(true)}
      className="mb-4 inline-flex items-center gap-2 rounded-full border border-border bg-card/60 px-3 py-1 text-xs text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground"
    >
      <MonitorCog className="h-3 w-3 text-primary" />
      {terminal ? `Terminal ${terminal}` : "Terminal não configurado"}
      <span className="text-primary">· alterar</span>
    </button>
  );

  return (
    <>
      <LoginPageShell
        badge={badgeTerminal}
        title={etapa === 1 ? "Bem-vindo" : "Digite sua senha"}
        subtitle={etapa === 1 ? "Digite seu código de usuário para continuar." : "Confirme sua identidade para acessar o caixa."}
      >
        {etapa === 1 ? (
          <form onSubmit={verificarUsuario} className="space-y-5">
            <div className="space-y-2">
              <Label htmlFor="login-codigo">Código do usuário</Label>
              <div className="relative">
                <Hash className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  ref={codigoRef}
                  id="login-codigo"
                  inputMode="numeric"
                  autoComplete="username"
                  placeholder="Digite o código"
                  value={codigo}
                  onChange={(e) => setCodigo(e.target.value)}
                  disabled={carregando}
                  className="h-14 bg-card/60 pl-9 text-center font-heading text-2xl font-bold focus-visible:border-primary"
                />
              </div>
            </div>
            <TecladoNumerico
              disabled={carregando}
              onTecla={(t) => setCampo((v) => v + t)}
              onApagar={() => setCampo((v) => v.slice(0, -1))}
              onLimpar={() => setCampo("")}
            />
            <Button type="submit" className="glow-primary h-12 w-full text-base" disabled={carregando || precisaTerminal}>
              {carregando ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Verificando…
                </>
              ) : (
                "Continuar"
              )}
            </Button>
          </form>
        ) : (
          <form onSubmit={validarSenha} className="space-y-5">
            <div className="flex items-center gap-4 rounded-xl border border-border bg-card/60 p-4">
              <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full border border-primary/30 bg-primary/15 font-heading text-xl font-bold text-primary">
                {operador?.foto ? (
                  <img src={`data:image/jpeg;base64,${operador.foto}`} alt="" className="h-full w-full object-cover" />
                ) : (
                  iniciais(operador?.nomeOperador ?? "")
                )}
              </div>
              <div>
                <p className="font-heading text-lg font-semibold">{operador?.nomeOperador}</p>
                <p className="text-sm text-muted-foreground">Código: {operador?.codigoOperador}</p>
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="login-senha">Senha</Label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  ref={senhaRef}
                  id="login-senha"
                  type="password"
                  autoComplete="current-password"
                  placeholder="Digite sua senha"
                  value={senha}
                  onChange={(e) => setSenha(e.target.value)}
                  disabled={carregando}
                  className="h-14 bg-card/60 pl-9 text-center font-heading text-2xl font-bold focus-visible:border-primary"
                />
              </div>
            </div>
            <TecladoNumerico
              disabled={carregando}
              onTecla={(t) => setCampo((v) => v + t)}
              onApagar={() => setCampo((v) => v.slice(0, -1))}
              onLimpar={() => setCampo("")}
            />
            <div className="grid grid-cols-2 gap-2">
              <Button type="button" variant="outline" className="h-12" onClick={voltar} disabled={carregando}>
                <ArrowLeft className="mr-2 h-4 w-4" /> Voltar
              </Button>
              <Button type="submit" className="glow-primary h-12 text-base" disabled={carregando}>
                {carregando ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Validando…
                  </>
                ) : (
                  "Entrar"
                )}
              </Button>
            </div>
          </form>
        )}
      </LoginPageShell>
      <ConfigurarTerminalDialog
        open={configurando || precisaTerminal}
        obrigatorio={precisaTerminal}
        atual={terminal}
        onOpenChange={setConfigurando}
        onSalvar={salvar}
      />
    </>
  );
}
