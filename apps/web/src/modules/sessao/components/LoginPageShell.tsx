import type { ReactNode } from "react";
import { CreditCard, FileText, Monitor, Receipt, ShieldCheck, ShoppingCart, Store } from "lucide-react";

const RECURSOS = [
  { icon: ShoppingCart, title: "Frente de caixa", desc: "Venda rápida por toque, teclado ou leitor de código de barras." },
  { icon: CreditCard, title: "TEF e POS", desc: "Cartão no pinpad ou na maquininha, com conciliação." },
  { icon: FileText, title: "NFC-e", desc: "Emissão, reimpressão e cancelamento do cupom fiscal." },
  { icon: Receipt, title: "Crediário e cheque", desc: "Parcelamento com análise de crédito e liberação por senha." },
] as const;

interface LoginPageShellProps {
  title: string;
  subtitle: string;
  children: ReactNode;
  /** Faixa acima do título (ex.: terminal configurado). */
  badge?: ReactNode;
}

/** Login do PDV no padrão Navy Trust do Manager V2: painel institucional à esquerda, formulário à direita. */
export function LoginPageShell({ title, subtitle, children, badge }: LoginPageShellProps) {
  return (
    <div className="dark grid min-h-screen bg-background text-foreground lg:grid-cols-2">
      <div className="relative hidden overflow-hidden bg-[hsl(224,40%,5%)] p-12 lg:flex lg:flex-col lg:justify-between">
        <div className="absolute inset-0 opacity-[0.18] [background-image:radial-gradient(circle_at_20%_20%,hsl(var(--primary))_1px,transparent_1px)] [background-size:34px_34px]" />
        <div className="absolute -right-32 -top-32 h-96 w-96 rounded-full bg-primary/20 blur-3xl" />
        <div className="absolute -bottom-40 -left-32 h-[28rem] w-[28rem] rounded-full bg-[hsl(199,89%,48%)]/15 blur-3xl" />

        <div className="relative flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-primary/30 bg-primary/15 backdrop-blur">
            <Store className="h-6 w-6 text-primary" />
          </div>
          <div>
            <div className="font-heading text-lg font-semibold tracking-tight">
              <span className="text-primary">Easy</span>PDV
            </div>
            <div className="text-[10px] uppercase tracking-[0.25em] text-muted-foreground">Frente de caixa · EasySoft Suite</div>
          </div>
        </div>

        <div className="relative space-y-10">
          <div className="max-w-lg space-y-4">
            <div className="inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-3 py-1 text-xs text-primary">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-primary" />
              Ponto de venda EasyFood
            </div>
            <h2 className="font-heading text-4xl font-bold leading-tight tracking-tight">
              Venda no balcão,
              <br />
              <span className="bg-gradient-to-r from-primary via-[hsl(173,70%,55%)] to-[hsl(199,89%,60%)] bg-clip-text text-transparent">
                sem fila e sem erro.
              </span>
            </h2>
            <p className="text-muted-foreground">
              Caixa, pagamentos, TEF e NFC-e num só lugar, ligado ao servidor da loja.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            {RECURSOS.map((r) => (
              <div key={r.title} className="rounded-xl border border-border/60 bg-card/40 p-4 backdrop-blur">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <r.icon className="h-4 w-4" />
                </div>
                <div className="mt-3 text-sm font-semibold">{r.title}</div>
                <div className="mt-1 text-xs leading-relaxed text-muted-foreground">{r.desc}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="relative flex items-center justify-between text-xs text-muted-foreground">
          <span>© EasySoft · Todos os direitos reservados</span>
          <span className="inline-flex items-center gap-1">
            <ShieldCheck className="h-3 w-3" /> Sessão protegida no servidor
          </span>
        </div>
      </div>

      <div className="relative flex items-center justify-center bg-[hsl(224,32%,7%)] p-6 sm:p-12">
        <div className="absolute inset-0 opacity-40 [background-image:linear-gradient(hsl(var(--border))_1px,transparent_1px),linear-gradient(90deg,hsl(var(--border))_1px,transparent_1px)] [background-size:48px_48px] [mask-image:radial-gradient(ellipse_at_center,black_30%,transparent_75%)]" />
        <div className="relative w-full max-w-md space-y-6">
          <div className="flex items-center gap-3 lg:hidden">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-primary/30 bg-primary/15">
              <Monitor className="h-6 w-6 text-primary" />
            </div>
            <div className="font-heading text-lg font-semibold">
              <span className="text-primary">Easy</span>PDV
            </div>
          </div>
          <div>
            {badge}
            <h1 className="font-heading text-3xl font-bold tracking-tight">{title}</h1>
            <p className="mt-2 text-muted-foreground">{subtitle}</p>
          </div>
          {children}
        </div>
      </div>
    </div>
  );
}
