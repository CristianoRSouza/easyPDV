"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import type { ComandaPdv, ProdutoPdv } from "@easypdv/shared";
import { useSessao } from "@/modules/sessao/hooks/use-sessao";
import { useProdutos } from "@/modules/produtos/hooks/use-produtos";
import { useComandas } from "@/modules/comandas/hooks/use-comandas";
import { lerPesoBalanca } from "@/modules/produtos/api/produtos-api";
import { filtrarProdutos, interpretarBusca, vendidoAPeso } from "@/modules/produtos/lib/busca";
import { BarraBusca, type BarraBuscaRef } from "@/modules/produtos/components/BarraBusca";
import { TecladoQuantidade } from "@/modules/produtos/components/TecladoQuantidade";
import { Carrinho } from "@/modules/carrinho/components/Carrinho";
import { DescontoDialog } from "@/modules/carrinho/components/DescontoDialog";
import { calcularTotaisExibidos, temItensAtivos } from "@/modules/carrinho/lib/carrinho";
import { ajusteAtual } from "@/modules/carrinho/lib/desconto";
import { BuscaClienteDialog } from "@/modules/cliente/components/BuscaClienteDialog";
import { SeletorCliente } from "@/modules/cliente/components/SeletorCliente";
import { useClienteVenda } from "@/modules/cliente/hooks/use-cliente-venda";
import { usePedirLiberacao } from "@/modules/liberacao/hooks/use-pedir-liberacao";
import { CancelarVendaDialog } from "@/modules/venda/components/CancelarVendaDialog";
import { mensagemDeFalha, useVendaAtual } from "@/modules/venda/hooks/use-venda-atual";
import { useItensVenda } from "@/modules/venda/hooks/use-itens-venda";
import { useDescontoVenda } from "@/modules/venda/hooks/use-desconto-venda";
import { CheckoutScreen } from "@/modules/checkout/components/CheckoutScreen";
import { useAcoesMenu, useRegistrarAcaoMenu } from "../hooks/acoes-menu";
import { useAtalhosFrente } from "../hooks/use-atalhos-frente";
import { BarraAcoesPdv } from "./BarraAcoesPdv";
import { PainelCatalogo } from "./PainelCatalogo";

/**
 * Frente de caixa com o caixa aberto (casca do `pages/Index.tsx`, quebrado conforme
 * telas.md §3.6): cliente, busca, catálogo, comandas e carrinho; F3 alterna para o checkout.
 */
export function TelaVenda({ nControleCaixa }: { nControleCaixa: number }) {
  const { data: operador } = useSessao();
  const produtosQ = useProdutos();
  const comandasQ = useComandas();
  const produtos = useMemo(() => produtosQ.data ?? [], [produtosQ.data]);

  const n = useVendaAtual(nControleCaixa, operador?.codigoOperador, produtos);
  const liberacao = usePedirLiberacao(n.vendaAberta);
  const itens = useItensVenda(n, liberacao.comLiberacao, nControleCaixa);
  const desconto = useDescontoVenda(n, liberacao.comLiberacao);
  const cliente = useClienteVenda(n);

  const [busca, setBusca] = useState("");
  const [quantidade, setQuantidade] = useState(1);
  /** Quantidade digitada/pesada pelo operador: produto a peso não lê a balança de novo. */
  const [qtdManual, setQtdManual] = useState(false);
  const [comanda, setComanda] = useState("");
  const [teclado, setTeclado] = useState<"quantidade" | "comanda" | null>(null);
  const [mostrarProdutos, setMostrarProdutos] = useState(true);
  const [mostrarComandas, setMostrarComandas] = useState(true);
  const [checkout, setCheckout] = useState(false);
  const [descontoAberto, setDescontoAberto] = useState(false);
  const [cancelarAberto, setCancelarAberto] = useState(false);
  const [pesando, setPesando] = useState(false);
  const barra = useRef<BarraBuscaRef>(null);

  const venda = n.vendaAberta;
  const ativos = temItensAtivos(n.carrinho.itens);

  // Recupera a venda em andamento ao abrir a tela/caixa (fluxos.md §3).
  const { recuperar } = n;
  useEffect(() => {
    void recuperar(true);
  }, [recuperar]);

  // Logout bloqueado com venda aberta (regra do legado).
  const { setBloquearSaida } = useAcoesMenu();
  useEffect(() => {
    setBloquearSaida(!!venda);
    return () => setBloquearSaida(false);
  }, [venda, setBloquearSaida]);

  const { enfileirar, novaVenda } = n;
  const novaVendaMenu = useCallback(() => void enfileirar(() => novaVenda(false)), [enfileirar, novaVenda]);
  const cancelarMenu = useCallback(() => setCancelarAberto(true), []);
  useRegistrarAcaoMenu("nova-venda", novaVendaMenu, !venda && !n.ocupado && !checkout);
  useRegistrarAcaoMenu("cancelar-venda", cancelarMenu, !!venda);

  const adicionarProduto = (produto: ProdutoPdv, qtdBusca?: number) => {
    const pesar = vendidoAPeso(produto.unidade) && qtdBusca === undefined && !qtdManual;
    void itens.adicionar(produto, qtdBusca ?? quantidade, pesar);
    setQuantidade(1);
    setQtdManual(false);
    setBusca("");
    barra.current?.focar();
  };

  const onEnterBusca = (texto: string) => {
    const r = interpretarBusca(texto, produtos);
    if (r.tipo === "quantidade") {
      setQuantidade(r.quantidade);
      setQtdManual(true);
      setBusca("");
    } else if (r.tipo === "produto") {
      adicionarProduto(r.produto, r.quantidade);
    } else if (texto.trim() && filtrarProdutos(produtos, texto).length === 0) {
      toast.error(`Produto "${texto.trim()}" não encontrado.`);
    }
  };

  const capturarPeso = async () => {
    setPesando(true);
    try {
      const r = await lerPesoBalanca();
      if (r?.success) {
        setQuantidade(r.peso);
        setQtdManual(true);
        toast.success(`Peso capturado: ${r.peso.toLocaleString("pt-BR")} ${r.unidade}`);
      } else toast.error(r?.erro || "Erro ao capturar o peso.");
    } catch (e) {
      toast.error(mensagemDeFalha(e, "Servidor do PDV não respondeu à leitura da balança."));
    } finally {
      setPesando(false);
    }
  };

  const abrirComanda = (c: ComandaPdv) =>
    toast.info(`Comanda ${c.numeroComanda} - Mesa ${c.numeroMesa || "balcão"}`, {
      description: "A importação dos itens da comanda ainda não está disponível na API.",
    });

  const finalizar = () => {
    if (!ativos) return;
    if (n.ocupado) return void toast.warning("Aguarde o processamento dos itens.");
    setCheckout(true);
  };

  useAtalhosFrente({
    ativo: !checkout,
    onF3: finalizar,
    onF7: () => ativos && setDescontoAberto(true),
    onF9: cliente.abrirBusca,
  });

  const voltarDoCheckout = () => {
    setCheckout(false);
    // O checkout pode ter mudado totais/cliente (delivery, frete).
    void n.recuperar(false);
    void cliente.atualizarPagamentos();
  };

  const vendaConcluida = () => {
    n.limpar();
    setCheckout(false);
    void cliente.atualizarPagamentos();
    void comandasQ.refetch();
  };

  const totais = calcularTotaisExibidos(n.carrinho);
  const comandasFiltradas = (comandasQ.data ?? []).filter((c) => c.numeroComanda.includes(comanda));
  const produtosFiltrados = filtrarProdutos(produtos, busca);
  const clienteExibido = venda?.cliente ?? (cliente.pendente ? { codigo: cliente.pendente.codigo, nome: cliente.pendente.nome } : null);
  const dialogoAberto = teclado !== null || descontoAberto || cancelarAberto || cliente.buscaAberta;

  return (
    <>
      {checkout ? (
        <div className="flex min-h-0 flex-1 flex-col p-4">
          <CheckoutScreen onVoltar={voltarDoCheckout} onVendaConcluida={vendaConcluida} onBuscarCliente={cliente.abrirBusca} />
        </div>
      ) : (
        <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 p-4 lg:grid-cols-3">
          <div className="flex min-h-0 flex-col gap-3 lg:col-span-2">
            <SeletorCliente cliente={clienteExibido} pendente={!venda && !!cliente.pendente} onBuscar={cliente.abrirBusca} />
            <BarraBusca
              ref={barra}
              valor={busca}
              onChange={setBusca}
              onEnter={onEnterBusca}
              quantidade={quantidade}
              onAbrirQuantidade={() => setTeclado("quantidade")}
              comanda={comanda}
              onAbrirComanda={() => setTeclado("comanda")}
              manterFoco={!dialogoAberto}
            />
            <BarraAcoesPdv
              mostrarProdutos={mostrarProdutos}
              mostrarComandas={mostrarComandas}
              onAlternarProdutos={() => setMostrarProdutos((v) => !v)}
              onAlternarComandas={() => setMostrarComandas((v) => !v)}
              onBuscarCliente={cliente.abrirBusca}
              onCapturarPeso={() => void capturarPeso()}
              pesando={pesando}
            />
            <div className="min-h-0 flex-1 overflow-y-auto pb-2">
              <PainelCatalogo
                mostrarProdutos={mostrarProdutos}
                mostrarComandas={mostrarComandas}
                produtos={produtosFiltrados}
                carregandoProdutos={produtosQ.isLoading}
                erroProdutos={produtosQ.isError ? (produtosQ.error?.message ?? "Erro desconhecido.") : null}
                onRecarregarProdutos={() => void produtosQ.refetch()}
                filtrando={busca.trim() !== ""}
                onAdicionar={(p) => adicionarProduto(p)}
                comandas={comandasFiltradas}
                erroComandas={comandasQ.isError}
                onComanda={abrirComanda}
              />
            </div>
          </div>
          <div className="min-h-[480px] lg:col-span-1 lg:min-h-0">
            <Carrinho
              carrinho={n.carrinho}
              ocupado={n.ocupado}
              onAlterarQuantidade={(item, q) => void itens.alterarQuantidade(item, q)}
              onEstornar={(item) => void itens.estornar(item)}
              onAbrirDesconto={() => setDescontoAberto(true)}
              onFinalizar={finalizar}
            />
          </div>
        </div>
      )}

      <TecladoQuantidade
        open={teclado === "quantidade"}
        onOpenChange={(v) => !v && setTeclado(null)}
        titulo="Quantidade"
        modo="quantidade"
        valorInicial={String(quantidade).replace(".", ",")}
        onConfirmar={(v) => {
          const q = Number(v.replace(",", "."));
          setQuantidade(q > 0 ? q : 1);
          setQtdManual(q > 0);
        }}
      />
      <TecladoQuantidade
        open={teclado === "comanda"}
        onOpenChange={(v) => !v && setTeclado(null)}
        titulo="Buscar comanda"
        modo="comanda"
        valorInicial={comanda}
        onConfirmar={setComanda}
      />
      <DescontoDialog
        open={descontoAberto}
        onOpenChange={setDescontoAberto}
        subtotal={totais.subtotal}
        atual={ajusteAtual(n.carrinho.descontos)}
        aplicando={desconto.aplicando}
        onAplicar={async (valor, tipo, ehDesconto) => (await desconto.aplicar(valor, tipo, ehDesconto)) && setDescontoAberto(false)}
        onRemover={async () => (await desconto.remover()) && setDescontoAberto(false)}
      />
      <CancelarVendaDialog
        open={cancelarAberto}
        onOpenChange={setCancelarAberto}
        onVendaCancelada={() => {
          n.limpar();
          setCheckout(false);
        }}
      />
      <BuscaClienteDialog open={cliente.buscaAberta} onOpenChange={cliente.setBuscaAberta} onSelecionar={(c) => void cliente.trocar(c)} />
      {liberacao.dialogo}
    </>
  );
}
