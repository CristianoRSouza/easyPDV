import { Logger } from "@nestjs/common";
import {
  MSG_NFCE_EMITIDA,
  type NfceCancelarRequisicao,
  type NfceCancelarResposta,
  type NfceEmitirRequisicao,
  type NfceEmitirResposta,
  type NfceImprimirRequisicao,
  type NfceImprimirResposta,
  type NfceVerificarRequisicao,
  type NfceVerificarResposta,
} from "@easypdv/shared";
import type { SessaoDoOperador } from "../../../common/auth/token.service";
import { ErroDoPdv } from "../../../common/erro-do-pdv";
import { MSG_SEM_EMITENTE } from "../../loja/domain/emitente";
import type { DbService, Sql } from "../../../db/db.service";
import type { Impressora } from "../../impressao/domain/impressora";
import type { VendaLeituraService, VendaParaFiscal } from "../../venda/application/venda-leitura.service";
import type { VendaService } from "../../venda/application/venda.service";
import {
  conferirPagamentos,
  formatarDecimalVirgula,
  paraCentavos,
  totalizarNfce,
  type TotaisNfce,
} from "../domain/calculos-fiscais";
import { montarDanfeNfce, type DadosDanfe } from "../domain/danfe";
import type { DestinatarioNfce, EmissorFiscal, EmitenteNfce, NfceParaEmitir, ResultadoEmissao } from "../domain/emissor-fiscal";
import {
  avaliarCertificado,
  avaliarPrazoCancelamento,
  danfeNaEmissao,
  danfeNaReimpressao,
  dataBr,
  dataLocal,
  MODO_IMPRESSAO_BANCO,
  PRAZO_CANCELAMENTO_MINUTOS,
  tempoDesdeEmissao,
  urlConsultaNfce,
  validarDocumentoConsumidor,
  validarJustificativa,
  type TipoImpressao,
} from "../domain/regras";
import type { EmitenteDoBanco, NfceDocumento, NfceRepository, VendaDaNfce } from "../infrastructure/nfce.repository";

export const MSG_CERTIFICADO_VENCIDO =
  "Certificado Digital Vencido. Renove o certificado A1 da loja para emitir ou cancelar NFC-e.";
export const MSG_NFCE_CANCELADA = "NFC-e cancelada com sucesso.";
export const MSG_DANFE_IMPRESSO = "DANFE da NFC-e enviado para a impressora.";

type ResultadoTx =
  | { tipo: "existente"; venda: VendaDaNfce; doc: NfceDocumento }
  | { tipo: "nova"; venda: VendaDaNfce; doc: NfceDocumento; danfe: DadosDanfe }
  | { tipo: "rejeitada"; resultado: ResultadoEmissao };

/** /nfce/verificar, /nfce/emitir, /nfce/imprimir e /nfce/cancelar. */
export class NfceService {
  private readonly log = new Logger("NfceService");

  constructor(
    private readonly db: DbService,
    private readonly repo: NfceRepository,
    private readonly emissor: EmissorFiscal,
    private readonly impressora: Impressora,
    private readonly vendas: VendaService,
    private readonly leitura: VendaLeituraService,
    private readonly agora: () => Date = () => new Date(),
  ) {}

  // ------------------------------------------------------------------------------------------
  // verificar

  async verificar(req: NfceVerificarRequisicao): Promise<NfceVerificarResposta> {
    const agora = this.agora();
    const venda = await this.repo.venda(this.db, req.n_controlecaixa, req.n_codigocupom);
    if (!venda) throw new ErroDoPdv("Venda não encontrada.", 404);
    const doc = await this.repo.nfceValida(this.db, venda.id);
    const cert = avaliarCertificado(await this.repo.validadeCertificado(this.db, venda.store_id), dataLocal(agora));
    const alerta = cert.alerta ? { alerta_certificado: cert.alerta } : {};

    if (doc?.status === "authorized") {
      const t = tempoDesdeEmissao(doc.issued_at, agora);
      return {
        success: true,
        statusCode: 200,
        msgErro: "",
        data: {
          ja_emitida: true,
          n_controlecaixa: req.n_controlecaixa,
          n_codigocupom: req.n_codigocupom,
          destinatario: nomeDestinatario(doc),
          numero_nfce: String(doc.number),
          chave_acesso: doc.access_key,
          datahora_emissao: doc.issued_at.toISOString(),
          tempo_desde_emissao: t.texto,
          minutos_desde_emissao: t.minutos,
          data_emissao: dataBr(doc.issued_at),
          modelo: String(doc.model),
          serie: String(doc.series),
          total_nota: doc.total_amount,
          cstat: String(doc.sefaz_status_code ?? 100),
          ...alerta,
        },
      };
    }
    if (venda.status === "cancelled") throw new ErroDoPdv("Venda cancelada não pode ter NFC-e emitida.", 409);
    if (cert.vencido) throw new ErroDoPdv(MSG_CERTIFICADO_VENCIDO, 403);
    return {
      success: true,
      statusCode: 200,
      msgErro: "",
      data: { ja_emitida: false, n_controlecaixa: req.n_controlecaixa, n_codigocupom: req.n_codigocupom, ...alerta },
    };
  }

  // ------------------------------------------------------------------------------------------
  // emitir

  async emitir(req: NfceEmitirRequisicao, sessao: SessaoDoOperador): Promise<NfceEmitirResposta> {
    const tipo = req.tipo_impressao as TipoImpressao;
    const documento = validarDocumentoConsumidor(req.documento);
    if (!documento.ok) throw new ErroDoPdv(documento.mensagem, 400);
    const agora = this.agora();

    const r = await this.db.transaction<ResultadoTx>(async (tx) => {
      const venda = await this.repo.venda(tx, req.n_controlecaixa, req.n_codigocupom, true);
      if (!venda) throw new ErroDoPdv("Venda não encontrada.", 404);
      if (venda.status === "cancelled") throw new ErroDoPdv("Venda cancelada não pode ter NFC-e emitida.", 409);

      // Reenvio (timeout de 60 s no front): devolve a nota que já existe, sem emitir outra.
      const existente = await this.repo.nfceValida(tx, venda.id);
      if (existente) return { tipo: "existente", venda, doc: existente };

      // decisoes.md item 1: o /nfce/emitir também finaliza a venda aberta e paga (idempotente).
      await this.vendas.finalizar(tx, { sessao, cashSessionId: req.n_controlecaixa, saleNumber: req.n_codigocupom });
      const fiscal = await this.leitura.obterParaFiscal(tx, req.n_controlecaixa, req.n_codigocupom);
      if (!fiscal) throw new ErroDoPdv("Venda não encontrada.", 404);

      const pendentes = await this.repo.itensComNcmPendente(tx, venda.id);
      if (pendentes.length > 0) {
        throw new ErroDoPdv(
          `Existem ${pendentes.length} item(ns) com NCM pendente (${pendentes.map((p) => p.str_descricao).join(", ")}). Corrija o NCM antes de emitir a NFC-e.`,
          400,
        );
      }
      await this.exigirCertificado(tx, venda.store_id, agora);
      const emitente = await this.carregarEmitente(tx);

      const totais = this.totalizar(fiscal);
      const conf = conferirPagamentos(totais.vNF, fiscal.payments.map((p) => p.amountCentavos), fiscal.totals);
      if (!conf.ok) throw new ErroDoPdv(conf.mensagem, 409);

      const fpEspecial = await this.tPagCupomEspecial(tx, req.fp_cupom_especial);
      const destinatario = await this.montarDestinatario(tx, req, documento.valor);
      const numero = await this.repo.reservarNumero(tx, venda.store_id, venda.nfce_series);

      const nfce: NfceParaEmitir = {
        ambiente: emitente.ambiente,
        modelo: 65,
        serie: venda.nfce_series,
        numero,
        emitidaEm: agora,
        emitente: emitente.dados,
        destinatario,
        itens: fiscal.items.map((it, i) => ({
          nItem: i + 1,
          codigo: it.productCode,
          descricao: it.description,
          ncm: it.ncm!,
          cfop: it.cfop ?? "5102",
          unidade: it.unit,
          quantidade: it.quantity,
          valorUnitarioCentavos: it.unitPriceCentavos,
          ...totais.itens[i],
        })),
        totais: { vProd: totais.vProd, vDesc: totais.vDesc, vOutro: totais.vOutro, vFrete: totais.vFrete, vBC: totais.vBC, vICMS: totais.vICMS, vNF: totais.vNF },
        pagamentos: fiscal.payments.map((p) => ({ tPag: p.tPag, descricao: p.description, valorCentavos: p.amountCentavos })),
        trocoCentavos: conf.vTroco,
        informacoesComplementares: null,
      };

      const resultado = await this.emissor.emitir(nfce);
      const doc = await this.repo.inserirNfce(tx, {
        saleId: venda.id,
        storeId: venda.store_id,
        terminalId: venda.terminal_id,
        series: venda.nfce_series,
        number: numero,
        accessKey: resultado.chaveAcesso,
        status: resultado.autorizada ? "authorized" : "rejected",
        environment: resultado.ambiente,
        isSimulated: resultado.simulada,
        issuedAt: agora,
        authorizedAt: resultado.autorizadaEm,
        sefazStatusCode: resultado.cStat,
        sefazMessage: resultado.xMotivo,
        authorizationProtocol: resultado.protocolo,
        totalAmount: totais.vNF / 100,
        icmsTotal: totais.vICMS / 100,
        recipientTaxId: destinatario?.documento ?? null,
        recipientName: destinatario?.nome ?? null,
        recipientEmail: destinatario?.email ?? null,
        delivery: destinatario?.endereco
          ? {
              street: destinatario.endereco.logradouro || null,
              streetNumber: destinatario.endereco.numero || null,
              complement: destinatario.endereco.complemento,
              district: destinatario.endereco.bairro || null,
              cityCode: destinatario.endereco.codigoMunicipio,
              zipCode: destinatario.endereco.cep,
            }
          : null,
        printMode: MODO_IMPRESSAO_BANCO[tipo],
        specialCouponPaymentType: fpEspecial,
        xml: resultado.xml,
        operatorCode: sessao.operatorId,
      });
      if (!resultado.autorizada) return { tipo: "rejeitada", resultado };
      return {
        tipo: "nova",
        venda,
        doc,
        danfe: this.dadosDanfe(emitente.dados, doc, fiscal, totais, resultado.urlConsulta),
      };
    });

    if (r.tipo === "rejeitada") {
      throw new ErroDoPdv(`NFC-e rejeitada pela SEFAZ: ${r.resultado.cStat} - ${r.resultado.xMotivo}`, 409);
    }

    let msg: string = MSG_NFCE_EMITIDA;
    const modo = danfeNaEmissao(tipo);
    if (r.tipo === "nova" && modo) {
      try {
        await this.impressora.imprimir({
          titulo: tituloDanfe(r.doc),
          linhas: montarDanfeNfce(r.danfe, modo),
          terminalCode: r.venda.terminal_code,
        });
      } catch (e) {
        // A nota já está autorizada: a falha de impressão não desfaz a emissão (reimprime pelo /nfce/imprimir).
        this.log.warn(`NFC-e ${r.doc.number} emitida, mas a impressão falhou: ${(e as Error).message}`);
        msg = `${MSG_NFCE_EMITIDA} Não foi possível imprimir o DANFE; use "Imprimir NFC-e".`;
      }
    }

    return {
      success: true,
      statusCode: 200,
      msgErro: "",
      data: {
        n_controlecaixa: req.n_controlecaixa,
        n_codigocupom: req.n_codigocupom,
        msg,
        tipo_impressao: tipo,
        documento: r.doc.recipient_tax_id ?? "",
        numero_nfe: String(r.doc.number),
        icms_total_nota: formatarDecimalVirgula(paraCentavos(r.doc.icms_total)),
      },
    };
  }

  // ------------------------------------------------------------------------------------------
  // imprimir

  async imprimir(req: NfceImprimirRequisicao): Promise<NfceImprimirResposta> {
    const tipo = req.tipo_impressao as TipoImpressao;
    if (tipo === "email") throw new ErroDoPdv("Envio da NFC-e por e-mail ainda não está disponível.", 400);
    const venda = await this.repo.venda(this.db, req.n_controlecaixa, req.n_codigocupom);
    if (!venda) throw new ErroDoPdv("Venda não encontrada.", 404);
    const valida = await this.repo.nfceValida(this.db, venda.id);
    const ultima = valida ?? (await this.repo.ultimaNfce(this.db, venda.id));
    const doc = ultima && (ultima.status === "authorized" || ultima.status === "cancelled") ? ultima : null;
    if (!doc) throw new ErroDoPdv("Nenhuma NFC-e autorizada para esta venda.", 404);

    const fiscal = await this.leitura.obterParaFiscal(this.db, req.n_controlecaixa, req.n_codigocupom);
    if (!fiscal) throw new ErroDoPdv("Venda não encontrada.", 404);
    const emitente = await this.carregarEmitente(this.db);
    const totais = this.totalizar(fiscal);
    const modo = danfeNaReimpressao(tipo);
    const danfe = this.dadosDanfe(emitente.dados, doc, fiscal, totais, urlConsultaNfce(emitente.dados.uf, doc.environment));

    await this.impressora.imprimir({ titulo: tituloDanfe(doc), linhas: montarDanfeNfce(danfe, modo), terminalCode: venda.terminal_code });
    await this.repo.registrarImpressao(this.db, doc.id, modo === "resumida" ? "summary" : "full");
    return {
      success: true,
      statusCode: 200,
      msgErro: "",
      data: { n_controlecaixa: req.n_controlecaixa, n_codigocupom: req.n_codigocupom, msg: MSG_DANFE_IMPRESSO, tipo_impressao: modo },
    };
  }

  // ------------------------------------------------------------------------------------------
  // cancelar

  async cancelar(req: NfceCancelarRequisicao, sessao: SessaoDoOperador): Promise<NfceCancelarResposta> {
    const just = validarJustificativa(req.justificativa);
    if (!just.ok) throw new ErroDoPdv(just.mensagem, 400);
    const agora = this.agora();

    await this.db.transaction(async (tx) => {
      const venda = await this.repo.venda(tx, req.n_controlecaixa, req.n_codigocupom, true);
      if (!venda) throw new ErroDoPdv("Venda não encontrada.", 404);
      const doc = await this.repo.ultimaNfce(tx, venda.id, true);
      if (!doc || doc.status === "rejected") throw new ErroDoPdv("Nenhuma NFC-e autorizada para esta venda.", 404);
      if (doc.status === "cancelled") throw new ErroDoPdv("A NFC-e desta venda já está cancelada.", 409);
      if (doc.status === "pending" || !doc.authorized_at || !doc.authorization_protocol) {
        throw new ErroDoPdv("A NFC-e desta venda ainda não foi autorizada pela SEFAZ.", 409);
      }
      const prazo = avaliarPrazoCancelamento(doc.authorized_at, agora);
      if (!prazo.dentro) {
        throw new ErroDoPdv(
          `Prazo de cancelamento expirado: a NFC-e foi autorizada há ${prazo.minutosDecorridos} minutos e só pode ser cancelada em até ${PRAZO_CANCELAMENTO_MINUTOS} minutos.`,
          409,
        );
      }
      await this.exigirCertificado(tx, venda.store_id, agora);
      const emitente = await this.carregarEmitente(tx);

      const res = await this.emissor.cancelar({
        chaveAcesso: doc.access_key,
        protocoloAutorizacao: doc.authorization_protocol,
        justificativa: just.valor,
        cnpj: emitente.dados.cnpj,
        cUF: emitente.dados.cUF,
        ambiente: doc.environment,
        solicitadoEm: agora,
      });
      if (!res.registrado) throw new ErroDoPdv(`Cancelamento rejeitado pela SEFAZ: ${res.cStat} - ${res.xMotivo}`, 409);
      await this.repo.registrarCancelamento(tx, {
        nfceId: doc.id,
        cancelledAt: res.registradoEm ?? agora,
        reason: just.valor,
        protocol: res.protocolo,
        xml: res.xml,
        statusCode: res.cStat,
        message: res.xMotivo,
        operatorCode: sessao.operatorId,
      });
    });

    return {
      success: true,
      statusCode: 200,
      msgErro: "",
      data: { n_controlecaixa: req.n_controlecaixa, n_codigocupom: req.n_codigocupom, msg: MSG_NFCE_CANCELADA },
    };
  }

  // ------------------------------------------------------------------------------------------
  // apoio

  private async exigirCertificado(tx: Sql, storeId: number, agora: Date) {
    const cert = avaliarCertificado(await this.repo.validadeCertificado(tx, storeId), dataLocal(agora));
    if (cert.vencido) throw new ErroDoPdv(MSG_CERTIFICADO_VENCIDO, 403);
  }

  /** Emitente ativo de public (`pdv.store_profile`): uma loja por PDV; `pdv.stores` é só âncora das FKs. */
  private async carregarEmitente(sql: Sql): Promise<{ dados: EmitenteNfce; ambiente: EmitenteDoBanco["nfce_environment"] }> {
    const e = await this.repo.emitente(sql);
    if (!e) throw new ErroDoPdv(MSG_SEM_EMITENTE, 404);
    if (!e.city_code || !e.city_name || !e.state_abbreviation || !e.state_code) {
      throw new ErroDoPdv("Cadastro da loja incompleto: informe o município do emitente para emitir NFC-e.", 400);
    }
    return {
      ambiente: e.nfce_environment,
      dados: {
        cnpj: e.tax_id,
        inscricaoEstadual: e.state_registration,
        razaoSocial: e.legal_name,
        nomeFantasia: e.trade_name,
        logradouro: e.street,
        numero: e.street_number,
        complemento: e.complement,
        bairro: e.district,
        codigoMunicipio: e.city_code,
        municipio: e.city_name,
        uf: e.state_abbreviation,
        cUF: e.state_code,
        cep: e.zip_code,
        telefone: e.phone,
      },
    };
  }

  private totalizar(fiscal: VendaParaFiscal): TotaisNfce {
    try {
      return totalizarNfce(
        fiscal.items.map((it) => ({ totalCentavos: it.totalCentavos, discountCentavos: it.discountCentavos, surchargeCentavos: it.surchargeCentavos })),
        fiscal.totals,
      );
    } catch (e) {
      throw new ErroDoPdv(`Não foi possível calcular os totais da NFC-e: ${(e as Error).message}`, 409);
    }
  }

  private async tPagCupomEspecial(tx: Sql, fp: number): Promise<string | null> {
    if (!fp) return null;
    const code = String(fp).padStart(2, "0");
    const nomes = await this.repo.nomesTPag(tx);
    if (!nomes.has(code)) throw new ErroDoPdv(`Forma de pagamento fiscal do cupom especial inválida: ${fp}.`, 400);
    return code;
  }

  private async montarDestinatario(tx: Sql, req: NfceEmitirRequisicao, documento: string | null): Promise<DestinatarioNfce | null> {
    const nome = req.nome_cliente?.trim() || null;
    const email = req.email?.trim() || null;
    let endereco: DestinatarioNfce["endereco"] = null;
    if (req.incluir_endereco_entrega) {
      const cod = (req.cod_cidade ?? "").replace(/\D/g, "");
      const cidade = /^\d{7}$/.test(cod) ? await this.repo.cidade(tx, Number(cod)) : null;
      const cep = (req.cep ?? "").replace(/\D/g, "");
      endereco = {
        logradouro: req.endereco?.trim() ?? "",
        numero: req.numero?.trim() ?? "",
        complemento: req.complemento?.trim() || null,
        bairro: req.bairro?.trim() ?? "",
        codigoMunicipio: cidade ? Number(cod) : null,
        municipio: cidade?.name ?? req.cidade?.trim() ?? "",
        uf: cidade?.uf ?? req.uf?.trim().toUpperCase() ?? "",
        cep: /^\d{8}$/.test(cep) ? cep : null,
      };
    }
    if (!documento && !nome && !email && !endereco) return null;
    return { documento, nome, email, endereco };
  }

  private dadosDanfe(emitente: EmitenteNfce, doc: NfceDocumento, fiscal: VendaParaFiscal, totais: TotaisNfce, urlConsulta: string): DadosDanfe {
    return {
      emitente,
      numero: doc.number,
      serie: doc.series,
      chaveAcesso: doc.access_key,
      protocolo: doc.authorization_protocol,
      autorizadaEm: doc.authorized_at,
      emitidaEm: doc.issued_at,
      ambiente: doc.environment,
      simulada: doc.is_simulated,
      cancelada: doc.status === "cancelled",
      urlConsulta,
      itens: fiscal.items.map((it) => ({
        codigo: it.productCode,
        descricao: it.description,
        quantidade: it.quantity,
        unidade: it.unit,
        valorUnitarioCentavos: it.unitPriceCentavos,
        totalCentavos: it.totalCentavos,
      })),
      totais: { vProd: totais.vProd, vDesc: totais.vDesc, vOutro: totais.vOutro, vFrete: totais.vFrete, vNF: totais.vNF, vICMS: totais.vICMS },
      pagamentos: fiscal.payments.map((p) => ({ descricao: p.description, valorCentavos: p.amountCentavos })),
      trocoCentavos: fiscal.totals.changeCentavos,
      destinatario: doc.recipient_tax_id || doc.recipient_name ? { documento: doc.recipient_tax_id, nome: doc.recipient_name } : null,
    };
  }
}

function nomeDestinatario(doc: NfceDocumento): string {
  if (doc.recipient_name) return doc.recipient_name;
  if (doc.recipient_tax_id) return doc.recipient_tax_id;
  return "CONSUMIDOR NAO IDENTIFICADO";
}

function tituloDanfe(doc: NfceDocumento): string {
  return `nfce-${doc.series}-${doc.number}`;
}
