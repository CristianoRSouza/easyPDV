import { Injectable } from "@nestjs/common";
import type {
  ClienteConsultarRequisicao,
  ClienteConsultarResposta,
  ClienteContaBancariaDeleteResposta,
  ClienteContasBancariasResposta,
  ClienteDocumentoRequisicao,
  ClienteDocumentoResposta,
  ClienteTelefoneResposta,
} from "@easypdv/shared";
import { erroNaFamilia } from "../../catalogo/http/familia";
import {
  dataBr,
  filtrosDaConsulta,
  letraPessoa,
  letraStatusCredito,
  MSG_CLIENTE,
  textoStatus,
  tipoDocumento,
} from "../domain/cliente";
import type { ClienteRepositorio } from "../infrastructure/cliente.repositorio";

const txt = (s: string | null | undefined) => (s ?? "").trim();

@Injectable()
export class ClienteService {
  constructor(private readonly clientes: ClienteRepositorio) {}

  /** Não encontrado → `data: {}` (o front testa `'codigo_cliente' in data`). */
  async porDocumento(req: ClienteDocumentoRequisicao): Promise<ClienteDocumentoResposta> {
    const c = await this.clientes.porDocumento(req.doc);
    if (!c) return { success: true, statusCode: 200, msgErro: MSG_CLIENTE.documentoNaoEncontrado, data: {} };
    return {
      success: true,
      statusCode: 200,
      msgErro: "",
      data: {
        codigo_cliente: c.code,
        nome_cliente: c.legal_name,
        endereco: txt(c.street),
        numero: txt(c.street_number),
        bairro: txt(c.district),
        complemento: txt(c.complement),
        documento: c.tax_id ?? "",
        tipo_docto: tipoDocumento(c.person_type),
        cep: txt(c.zip_code),
        codigo_cidade: c.city_code != null ? String(c.city_code) : "",
        cidade: txt(c.city_name),
        estado: txt(c.state),
      },
    };
  }

  /** Não encontrado → 404 `{ success:false, erro }` (o front mostra "inserir"). */
  async porTelefone(telefone: string): Promise<ClienteTelefoneResposta> {
    const linhas = await this.clientes.porTelefone(telefone);
    if (linhas.length === 0) throw erroNaFamilia("A", MSG_CLIENTE.telefoneNaoEncontrado, 404);
    return {
      success: true,
      clientes: linhas.map((c) => ({
        codigoCliente: c.code,
        nome: c.legal_name,
        endereco: txt(c.street),
        numero: txt(c.street_number),
        bairro: txt(c.district),
        complemento: txt(c.complement),
        codigoCidade: c.city_code != null ? String(c.city_code) : "",
        cidade: txt(c.city_name),
        estado: txt(c.state),
      })),
    };
  }

  async consultar(req: ClienteConsultarRequisicao): Promise<ClienteConsultarResposta> {
    const filtros = filtrosDaConsulta(req);
    const linhas = filtros.semResultado ? [] : await this.clientes.consultar(filtros);
    return {
      success: true,
      statusCode: 200,
      msgErro: "",
      data: {
        total: linhas.length,
        clientes: linhas.map((c) => ({
          codigo_cliente: c.code,
          fantasia_conjunta: txt(c.trade_name),
          razao_nome: c.legal_name,
          cnpj_cpf: c.tax_id ?? "",
          ie_rg: txt(c.state_registration),
          endereco: txt(c.street),
          end_numero: txt(c.street_number),
          bairro: txt(c.district),
          complemento: txt(c.complement),
          cidade: txt(c.city_name),
          estado: txt(c.state),
          cep: txt(c.zip_code),
          fone1: c.fone1 ?? "",
          fone2: c.fone2 ?? "",
          fone3: c.fone3 ?? "",
          status_cliente: textoStatus(c.status),
          ativo_inativo: textoStatus(c.status),
          fisico_juridico: letraPessoa(c.person_type),
          obs: txt(c.notes),
          credito: c.credit_limit,
          status_credito: letraStatusCredito(c.credit_status),
          cliente_desde: dataBr(c.customer_since),
          deconto_a_vista: c.cash_discount_percent,
          deconto_a_prazo: c.term_discount_percent,
        })),
      },
    };
  }

  /** Contas de cheque do cliente. Cliente inexistente ou sem contas → `[]`. */
  async contas(codigoCliente: string): Promise<ClienteContasBancariasResposta> {
    const linhas = await this.clientes.contasDoCliente(codigoCliente);
    return linhas.map((a) => ({
      codigo_contabanco: a.id,
      str_codigoconta: a.account_code,
      str_agencia: a.branch,
      str_agencia_digito: a.branch_check_digit ?? "",
      str_conta: a.account,
      str_conta_digito: a.account_check_digit ?? "",
      str_codigobanco: a.bank_code,
      str_nomebanco: a.bank_name,
      str_comp: a.clearing_code,
      str_c1: a.c1 ?? "",
    }));
  }

  async excluirConta(codigoConta: string): Promise<ClienteContaBancariaDeleteResposta> {
    const n = await this.clientes.excluirConta(codigoConta);
    if (n === 0) throw erroNaFamilia("C", MSG_CLIENTE.contaNaoEncontrada(codigoConta), 404);
    return { success: true, statuscode: 200, msgerro: MSG_CLIENTE.contaExcluida };
  }
}
