/**
 * Catálogo único de rotas: método + caminho + família de envelope + esquemas.
 *
 * - `ROTAS`: rotas do backend, relativas a `PREFIXO_API` ("/api").
 * - `ROTAS_AGENTE_TEF`: agente TEF local, relativas a `BASE_AGENTE_TEF`.
 *
 * Convenção de `requisicao`: em GET é a query string; em POST/PUT é o corpo.
 * Parâmetros de caminho (`:x`) ficam em `params`.
 */
import { z } from "zod";
import type { FamiliaEnvelope } from "./comum";
import * as auth from "./auth";
import * as caixa from "./caixa";
import * as catalogo from "./catalogo";
import * as cliente from "./cliente";
import * as hardware from "./hardware";
import * as liberacao from "./liberacao";
import * as loja from "./loja";
import * as nfce from "./nfce";
import * as pagamento from "./pagamento";
import * as tef from "./tef";
import * as venda from "./venda";

export const PREFIXO_API = "/api" as const;
export const BASE_AGENTE_TEF = "https://localhost:4090/v2" as const;

export type MetodoHttp = "GET" | "POST" | "PUT";

export interface DefinicaoRota {
  metodo: MetodoHttp;
  caminho: string;
  familia: FamiliaEnvelope;
  /** Sem Bearer (só `/status` e `/auth/*`). */
  publica?: boolean;
  /** Rota criada na V2 (não existe no legado). */
  nova?: boolean;
  params?: z.ZodType;
  requisicao?: z.ZodType;
  resposta: z.ZodType;
  erro?: z.ZodType;
}

function rota<const R extends DefinicaoRota>(r: R): R {
  return r;
}

export const ROTAS = {
  // --- hardware / infra
  status: rota({ metodo: "GET", caminho: "/status", familia: "livre", publica: true, resposta: hardware.statusResposta }),
  balancaPeso: rota({ metodo: "GET", caminho: "/balanca/peso", familia: "A", resposta: hardware.balancaPesoResposta, erro: hardware.balancaPesoErro }),
  impressaoCupom: rota({ metodo: "POST", caminho: "/impressao/cupom", familia: "A", requisicao: hardware.impressaoCupomRequisicao, resposta: hardware.impressaoCupomResposta, erro: hardware.impressaoCupomErro }),

  // --- auth
  authUsuario: rota({ metodo: "GET", caminho: "/auth/usuario/:codigo", familia: "A", publica: true, params: auth.authUsuarioParams, resposta: auth.authUsuarioResposta, erro: auth.authUsuarioErro }),
  authLogin: rota({ metodo: "POST", caminho: "/auth/login", familia: "A", publica: true, requisicao: auth.authLoginRequisicao, resposta: auth.authLoginResposta, erro: auth.authLoginErro }),

  // --- loja / caixa
  lojaPdv: rota({ metodo: "GET", caminho: "/loja/pdv", familia: "A", resposta: loja.lojaPdvResposta, erro: loja.lojaPdvErro }),
  caixaStatus: rota({ metodo: "GET", caminho: "/caixa/status", familia: "A", resposta: caixa.caixaStatusResposta, erro: caixa.caixaStatusErro }),
  caixaAberturaDados: rota({ metodo: "GET", caminho: "/caixa/abertura", familia: "A", resposta: caixa.caixaAberturaDadosResposta, erro: caixa.caixaAberturaDadosErro }),
  caixaAbrir: rota({ metodo: "POST", caminho: "/caixa/abertura", familia: "A", requisicao: caixa.caixaAbrirRequisicao, resposta: caixa.caixaAbrirResposta, erro: caixa.caixaAbrirErro }),

  // --- catálogo
  produtosPdv: rota({ metodo: "GET", caminho: "/produtos/pdv", familia: "D", resposta: catalogo.produtosPdvResposta, erro: catalogo.produtosPdvErro }),
  comandasPdv: rota({ metodo: "GET", caminho: "/comandas/pdv", familia: "D", resposta: catalogo.comandasPdvResposta, erro: catalogo.comandasPdvErro }),
  formasPagamentoPdv: rota({ metodo: "POST", caminho: "/formapagto/pdv", familia: "D", requisicao: catalogo.formasPagamentoPdvRequisicao, resposta: catalogo.formasPagamentoPdvResposta, erro: catalogo.formasPagamentoPdvErro }),
  preferenciasFormaPagto: rota({ metodo: "POST", caminho: "/preferencias/formapagto", familia: "C", requisicao: catalogo.preferenciasFormaPagtoRequisicao, resposta: catalogo.preferenciasFormaPagtoResposta, erro: catalogo.preferenciasFormaPagtoErro }),
  preferenciasRestaurarPadrao: rota({ metodo: "POST", caminho: "/preferencias/formapagto/restaurar-padrao", familia: "C", requisicao: catalogo.preferenciasRestaurarPadraoRequisicao, resposta: catalogo.preferenciasRestaurarPadraoResposta, erro: catalogo.preferenciasRestaurarPadraoErro }),
  nfceFormasPagamento: rota({ metodo: "GET", caminho: "/nfce/formapagto", familia: "C", resposta: catalogo.nfceFormasPagamentoResposta, erro: catalogo.nfceFormasPagamentoErro }),
  bancos: rota({ metodo: "GET", caminho: "/bancos", familia: "D", resposta: catalogo.bancosResposta }),
  contasBancarias: rota({ metodo: "GET", caminho: "/contas_bancarias", familia: "B", resposta: catalogo.contasBancariasResposta, erro: catalogo.contasBancariasErro }),
  adquirentesCartao: rota({ metodo: "GET", caminho: "/adquirentecartao", familia: "D", resposta: catalogo.adquirentesCartaoResposta }),
  operadorasCartao: rota({ metodo: "GET", caminho: "/operadoracartao", familia: "D", requisicao: catalogo.operadorasCartaoRequisicao, resposta: catalogo.operadorasCartaoResposta }),
  planosCartao: rota({ metodo: "GET", caminho: "/planocartao", familia: "D", requisicao: catalogo.planosCartaoRequisicao, resposta: catalogo.planosCartaoResposta }),
  cbsUf: rota({ metodo: "GET", caminho: "/cbs/uf", familia: "C", resposta: catalogo.cbsUfResposta, erro: catalogo.cbsUfErro }),
  cidade: rota({ metodo: "GET", caminho: "/cidade", familia: "C", requisicao: catalogo.cidadeRequisicao, resposta: catalogo.cidadeResposta, erro: catalogo.cidadeErro }),
  motoboyLista: rota({ metodo: "GET", caminho: "/motoboy/lista", familia: "A", resposta: catalogo.motoboyListaResposta, erro: catalogo.motoboyListaErro }),

  // --- cliente
  clienteDocumento: rota({ metodo: "GET", caminho: "/cliente/documento", familia: "B", requisicao: cliente.clienteDocumentoRequisicao, resposta: cliente.clienteDocumentoResposta, erro: cliente.clienteDocumentoErro }),
  clienteTelefone: rota({ metodo: "GET", caminho: "/cliente/telefone", familia: "A", requisicao: cliente.clienteTelefoneRequisicao, resposta: cliente.clienteTelefoneResposta, erro: cliente.clienteTelefoneErro }),
  clienteConsultar: rota({ metodo: "POST", caminho: "/cliente/consultar", familia: "B", requisicao: cliente.clienteConsultarRequisicao, resposta: cliente.clienteConsultarResposta, erro: cliente.clienteConsultarErro }),
  clienteContasBancarias: rota({ metodo: "GET", caminho: "/cliente/contasbancarias", familia: "D", requisicao: cliente.clienteContasBancariasRequisicao, resposta: cliente.clienteContasBancariasResposta }),
  clienteContaBancariaDelete: rota({ metodo: "POST", caminho: "/cliente/contabancaria/delete", familia: "C", requisicao: cliente.clienteContaBancariaDeleteRequisicao, resposta: cliente.clienteContaBancariaDeleteResposta, erro: cliente.clienteContaBancariaDeleteErro }),
  vendaClienteAtualizar: rota({ metodo: "POST", caminho: "/venda/cliente/atualizar", familia: "B", requisicao: cliente.vendaClienteAtualizarRequisicao, resposta: cliente.vendaClienteAtualizarResposta, erro: cliente.vendaClienteAtualizarErro }),

  // --- venda
  vendaNova: rota({ metodo: "POST", caminho: "/venda/nova", familia: "A", requisicao: venda.vendaNovaRequisicao, resposta: venda.vendaNovaResposta, erro: venda.vendaNovaErro }),
  vendaAberta: rota({ metodo: "POST", caminho: "/venda/aberta", familia: "C+E", requisicao: venda.vendaAbertaRequisicao, resposta: venda.vendaAbertaResposta, erro: venda.vendaAbertaErro }),
  vendaItemAdd: rota({ metodo: "POST", caminho: "/venda/item/add", familia: "B'", requisicao: venda.vendaItemAddRequisicao, resposta: venda.vendaItemAddResposta, erro: venda.vendaItemAddErro }),
  vendaItemAtualizar: rota({ metodo: "PUT", caminho: "/venda/item", familia: "B'", requisicao: venda.vendaItemAtualizarRequisicao, resposta: venda.vendaItemAtualizarResposta, erro: venda.vendaItemAtualizarErro }),
  vendaDesconto: rota({ metodo: "PUT", caminho: "/venda/desconto", familia: "C'", requisicao: venda.vendaDescontoRequisicao, resposta: venda.vendaDescontoResposta, erro: venda.vendaDescontoErro }),
  vendaEstornar: rota({ metodo: "POST", caminho: "/venda/estornar", familia: "B'", requisicao: venda.vendaEstornarRequisicao, resposta: venda.vendaEstornarResposta, erro: venda.vendaEstornarErro }),
  vendaFinalizar: rota({ metodo: "POST", caminho: "/venda/finalizar", familia: "C", nova: true, requisicao: venda.vendaFinalizarRequisicao, resposta: venda.vendaFinalizarResposta, erro: venda.vendaFinalizarErro }),

  // --- pagamento
  vendaFormaPagtoListar: rota({ metodo: "GET", caminho: "/venda/formapagto", familia: "C", requisicao: pagamento.vendaFormaPagtoListarRequisicao, resposta: pagamento.vendaFormaPagtoListarResposta, erro: pagamento.vendaFormaPagtoListarErro }),
  vendaFormaPagtoAdd: rota({ metodo: "POST", caminho: "/venda/formapagto/add", familia: "C", requisicao: pagamento.vendaFormaPagtoAddRequisicao, resposta: pagamento.vendaFormaPagtoAddResposta, erro: pagamento.vendaFormaPagtoAddErro }),
  vendaFormaPagtoDelete: rota({ metodo: "POST", caminho: "/venda/formapagto/delete", familia: "C", requisicao: pagamento.vendaFormaPagtoDeleteRequisicao, resposta: pagamento.vendaFormaPagtoDeleteResposta, erro: pagamento.vendaFormaPagtoDeleteErro }),
  vendaFormaPagtoEdit: rota({ metodo: "POST", caminho: "/venda/formapagto/edit", familia: "C", requisicao: pagamento.vendaFormaPagtoEditRequisicao, resposta: pagamento.vendaFormaPagtoEditResposta, erro: pagamento.vendaFormaPagtoEditErro }),
  vendaFormaPagtoPrazo: rota({ metodo: "POST", caminho: "/venda/formapagto/prazo", familia: "C", requisicao: pagamento.vendaFormaPagtoPrazoRequisicao, resposta: pagamento.vendaFormaPagtoPrazoResposta, erro: pagamento.vendaFormaPagtoPrazoErro }),
  vendaFormaPagtoCreditoVerificar: rota({ metodo: "POST", caminho: "/venda/formapagto/credito/verificar", familia: "C", requisicao: pagamento.vendaFormaPagtoCreditoVerificarRequisicao, resposta: pagamento.vendaFormaPagtoCreditoVerificarResposta, erro: pagamento.vendaFormaPagtoCreditoVerificarErro }),

  // --- TEF (backend)
  tefAtivarPinpad: rota({ metodo: "POST", caminho: "/venda/tef/ativar-pinpad", familia: "C", requisicao: tef.tefAtivarPinpadRequisicao, resposta: tef.tefAtivarPinpadResposta, erro: tef.tefAtivarPinpadErro }),
  tefFinalizarTransacao: rota({ metodo: "POST", caminho: "/venda/tef/finalizar-transacao", familia: "C", requisicao: tef.tefFinalizarTransacaoRequisicao, resposta: tef.tefFinalizarTransacaoResposta, erro: tef.tefFinalizarTransacaoErro }),
  tefCancelarTransacao: rota({ metodo: "POST", caminho: "/venda/tef/cancelar-transacao", familia: "C", requisicao: tef.tefCancelarTransacaoRequisicao, resposta: tef.tefCancelarTransacaoResposta, erro: tef.tefCancelarTransacaoErro }),
  tefReimprimirComprovante: rota({ metodo: "POST", caminho: "/venda/tef/reimprimir-comprovante", familia: "C", requisicao: tef.tefReimprimirComprovanteRequisicao, resposta: tef.tefReimprimirComprovanteResposta, erro: tef.tefReimprimirComprovanteErro }),
  tefEventos: rota({ metodo: "POST", caminho: "/tef/eventos", familia: "C", nova: true, requisicao: tef.tefEventosRequisicao, resposta: tef.tefEventosResposta, erro: tef.tefEventosErro }),

  // --- liberação
  operadorUltimoAcesso: rota({ metodo: "POST", caminho: "/operador/ultimoacesso", familia: "C", requisicao: liberacao.operadorUltimoAcessoRequisicao, resposta: liberacao.operadorUltimoAcessoResposta, erro: liberacao.operadorUltimoAcessoErro }),
  operadorPedirSenha: rota({ metodo: "POST", caminho: "/operador/pedirsenha", familia: "C", requisicao: liberacao.operadorPedirSenhaRequisicao, resposta: liberacao.operadorPedirSenhaResposta, erro: liberacao.operadorPedirSenhaErro }),
  operadorValidarSenha: rota({ metodo: "POST", caminho: "/operador/validarsenha", familia: "C", requisicao: liberacao.operadorValidarSenhaRequisicao, resposta: liberacao.operadorValidarSenhaResposta, erro: liberacao.operadorValidarSenhaErro }),

  // --- NFC-e
  nfceVerificar: rota({ metodo: "POST", caminho: "/nfce/verificar", familia: "B", requisicao: nfce.nfceVerificarRequisicao, resposta: nfce.nfceVerificarResposta, erro: nfce.nfceVerificarErro }),
  nfceValidarNcm: rota({ metodo: "POST", caminho: "/nfce/validar-ncm", familia: "B", requisicao: nfce.nfceValidarNcmRequisicao, resposta: nfce.nfceValidarNcmResposta, erro: nfce.nfceValidarNcmErro }),
  nfceValidarNcmCadastro: rota({ metodo: "POST", caminho: "/nfce/validar-ncm-cadastro", familia: "B", requisicao: nfce.nfceValidarNcmCadastroRequisicao, resposta: nfce.nfceValidarNcmCadastroResposta, erro: nfce.nfceValidarNcmCadastroErro }),
  nfceCorrigirNcm: rota({ metodo: "POST", caminho: "/nfce/corrigir-ncm", familia: "B", requisicao: nfce.nfceCorrigirNcmRequisicao, resposta: nfce.nfceCorrigirNcmResposta, erro: nfce.nfceCorrigirNcmErro }),
  nfceEmitir: rota({ metodo: "POST", caminho: "/nfce/emitir", familia: "B", requisicao: nfce.nfceEmitirRequisicao, resposta: nfce.nfceEmitirResposta, erro: nfce.nfceEmitirErro }),
  nfceImprimir: rota({ metodo: "POST", caminho: "/nfce/imprimir", familia: "B", requisicao: nfce.nfceImprimirRequisicao, resposta: nfce.nfceImprimirResposta, erro: nfce.nfceImprimirErro }),
  nfceCancelar: rota({ metodo: "POST", caminho: "/nfce/cancelar", familia: "B", requisicao: nfce.nfceCancelarRequisicao, resposta: nfce.nfceCancelarResposta, erro: nfce.nfceCancelarErro }),
} as const;

export const ROTAS_AGENTE_TEF = {
  status: rota({ metodo: "GET", caminho: "/status", familia: "agente", resposta: tef.agenteTefStatusResposta }),
  pinpadInit: rota({ metodo: "POST", caminho: "/pinpad/init", familia: "agente", requisicao: tef.agenteTefPinpadInitRequisicao, resposta: tef.agenteTefPinpadInitResposta }),
  autorizacao: rota({ metodo: "POST", caminho: "/charge/authorization", familia: "agente", requisicao: tef.agenteTefAutorizacaoRequisicao, resposta: tef.agenteTefAutorizacaoResposta }),
  confirmacao: rota({ metodo: "GET", caminho: "/charge/confirmation/:nsu", familia: "agente", params: tef.agenteTefNsuParams, resposta: tef.agenteTefConfirmacaoResposta }),
  cancelamento: rota({ metodo: "GET", caminho: "/charge/cancelation/by-id/:nsu", familia: "agente", params: tef.agenteTefNsuParams, resposta: tef.agenteTefCancelamentoResposta }),
  buscaPorNsu: rota({ metodo: "GET", caminho: "/charge/by-nsu/:nsu", familia: "agente", params: tef.agenteTefNsuParams, resposta: tef.agenteTefBuscaPorNsuResposta }),
  pendentes: rota({ metodo: "GET", caminho: "/charge/pending", familia: "agente", requisicao: tef.agenteTefPendentesRequisicao, resposta: tef.agenteTefPendentesResposta }),
  desfazimento: rota({ metodo: "GET", caminho: "/charge/reversal/by-nsu/:nsu", familia: "agente", params: tef.agenteTefNsuParams, resposta: tef.agenteTefDesfazimentoResposta }),
  desativacao: rota({ metodo: "GET", caminho: "/pinpad/deactivation", familia: "agente", resposta: tef.agenteTefDesativacaoResposta }),
} as const;

export type NomeRota = keyof typeof ROTAS;
export type NomeRotaAgenteTef = keyof typeof ROTAS_AGENTE_TEF;

/**
 * Substitui os parâmetros `:x` do caminho (com `encodeURIComponent`).
 * Lança se faltar algum parâmetro.
 */
export function montarCaminho(
  caminho: string,
  params: Record<string, string | number> = {},
): string {
  return caminho.replace(/:([A-Za-z_]\w*)/g, (_, nome: string) => {
    const valor = params[nome];
    if (valor === undefined) {
      throw new Error(`Parâmetro de rota ausente: ${nome}`);
    }
    return encodeURIComponent(String(valor));
  });
}
