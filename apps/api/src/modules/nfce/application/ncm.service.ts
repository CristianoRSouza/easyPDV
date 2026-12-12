import type {
  NfceCorrigirNcmRequisicao,
  NfceCorrigirNcmResposta,
  NfceValidarNcmCadastroResposta,
  NfceValidarNcmRequisicao,
  NfceValidarNcmResposta,
} from "@easypdv/shared";
import { ErroDoPdv } from "../../../common/erro-do-pdv";
import type { DbService } from "../../../db/db.service";
import { dataLocal, formatarNcm, mensagemNcm, ncmVigente } from "../domain/regras";
import type { NfceRepository } from "../infrastructure/nfce.repository";

type DadosValidarNcm = NfceValidarNcmResposta["data"];

export const MSG_NCM = {
  corrigidoSoNaVenda:
    "NCM corrigido somente nesta venda. Corrija o cadastro do produto no ERP para que as próximas vendas saiam com o NCM certo.",
  semVenda: "Sem venda informada: o cadastro do produto é mantido pelo ERP. Corrija o NCM no ERP.",
} as const;
type DadosCorrigir = NfceCorrigirNcmResposta["data"];

/** Erro do /nfce/validar-ncm: o front lê `data.tem_pendencias` sem olhar `success`, então `data` vem sempre. */
export class ErroValidarNcm extends ErroDoPdv {
  constructor(mensagem: string, status: number, readonly data: DadosValidarNcm) {
    super(mensagem, status, { success: false, statusCode: status, msgErro: mensagem, data });
  }
}

/** Erro do /nfce/corrigir-ncm com o detalhe por item. */
export class ErroCorrigirNcm extends ErroDoPdv {
  constructor(mensagem: string, status: number, readonly data?: DadosCorrigir) {
    super(mensagem, status, { success: false, statusCode: status, msgErro: mensagem, erro: mensagem, ...(data ? { data } : {}) });
  }
}

/** /nfce/validar-ncm, /nfce/validar-ncm-cadastro e /nfce/corrigir-ncm. */
export class NcmService {
  constructor(
    private readonly db: DbService,
    private readonly repo: NfceRepository,
    private readonly agora: () => Date = () => new Date(),
  ) {}

  async validarVenda(req: NfceValidarNcmRequisicao): Promise<NfceValidarNcmResposta> {
    const base: DadosValidarNcm = {
      n_controlecaixa: req.n_controlecaixa,
      n_codigocupom: req.n_codigocupom,
      n_controleorcamento: req.n_controleorcamento,
      n_codigoorcamento: req.n_codigoorcamento,
      tem_pendencias: false,
      total_itens_pendentes: 0,
      itens: [],
    };
    const venda = await this.repo.venda(this.db, req.n_controlecaixa, req.n_codigocupom);
    if (!venda) throw new ErroValidarNcm("Venda não encontrada.", 404, base);

    const pendentes = await this.repo.itensComNcmPendente(this.db, venda.id);
    const itens = pendentes.map((p) => ({
      ...p,
      n_controlecaixa: req.n_controlecaixa,
      n_codigocupom: req.n_codigocupom,
      n_controleorcamento: req.n_controleorcamento,
      n_codigoorcamento: req.n_codigoorcamento,
    }));
    return {
      success: true,
      statusCode: 200,
      msgErro: "",
      data: { ...base, tem_pendencias: itens.length > 0, total_itens_pendentes: itens.length, itens },
    };
  }

  async validarCadastro(ncm: string): Promise<NfceValidarNcmCadastroResposta> {
    const hoje = dataLocal(this.agora());
    const cadastro = await this.repo.ncm(this.db, ncm);
    const { ativo, mensagem } = mensagemNcm(ncm, cadastro, hoje);
    return {
      success: true,
      statusCode: 200,
      status: 200,
      msgErro: "",
      msg: "",
      data: {
        ncm_informado: ncm,
        ncm_formatado: formatarNcm(ncm),
        existe_no_cadastro: cadastro !== null,
        ativo,
        vigencia_fim: cadastro?.valid_until ?? null,
        mensagem,
      },
    };
  }

  /**
   * Corrige o NCM SÓ no item da venda (snapshot), item a item, numa transação. Desde a migração 0005
   * o cadastro do produto é de `public` (mantido pelo ERP/Sync): o PDV não grava lá, e a resposta
   * avisa para corrigir o cadastro no ERP. Contrato HTTP igual ao legado (mesmos campos).
   * Itens com erro (NCM inválido, sem venda, item de outro produto, venda com NFC-e autorizada) não
   * impedem os outros. Se nenhum item for atualizado, responde erro.
   */
  async corrigir(req: NfceCorrigirNcmRequisicao): Promise<NfceCorrigirNcmResposta> {
    const hoje = dataLocal(this.agora());
    const dados = await this.db.transaction(async (tx) => {
      const erros: NonNullable<DadosCorrigir["erros"]> = [];
      let atualizados = 0;
      const vendas = new Map<string, number | null>();

      for (const [index, it] of req.itens.entries()) {
        const falhar = (erro: string) => erros.push({ index, n_codigoproduto: it.n_codigoproduto, erro });

        const ncm = await this.repo.ncm(tx, it.ncm);
        if (!ncm || !ncmVigente(ncm, hoje)) {
          falhar(mensagemNcm(it.ncm, ncm, hoje).mensagem);
          continue;
        }
        if (!(it.n_controlecaixa > 0 && it.n_codigocupom > 0)) {
          falhar(MSG_NCM.semVenda);
          continue;
        }

        const chave = `${it.n_controlecaixa}/${it.n_codigocupom}`;
        if (!vendas.has(chave)) {
          const venda = await this.repo.venda(tx, it.n_controlecaixa, it.n_codigocupom, true);
          if (!venda) vendas.set(chave, null);
          else if (venda.status === "cancelled") vendas.set(chave, -1);
          else vendas.set(chave, (await this.repo.nfceValida(tx, venda.id)) ? -2 : venda.id);
        }
        const saleId = vendas.get(chave)!;
        if (saleId === null) {
          falhar("Venda não encontrada.");
          continue;
        }
        if (saleId === -1) {
          falhar("Venda cancelada.");
          continue;
        }
        if (saleId === -2) {
          falhar("A venda já tem NFC-e emitida; o NCM do item não pode mais ser alterado.");
          continue;
        }

        const n = await this.repo.atualizarNcmItem(tx, { saleId, lineNumber: it.n_itemproduto, productCode: it.n_codigoproduto, ncm: it.ncm });
        if (n === 0) {
          falhar(`Item ${it.n_itemproduto} da venda não é deste produto.`);
          continue;
        }
        atualizados++;
      }
      return { itens_recebidos: req.itens.length, itens_atualizados: atualizados, itens_com_erro: erros.length, erros };
    });

    if (dados.itens_atualizados === 0) {
      throw new ErroCorrigirNcm(dados.erros[0]?.erro ?? "Nenhum NCM foi atualizado.", 400, dados);
    }
    return { success: true, statusCode: 200, msgErro: MSG_NCM.corrigidoSoNaVenda, data: dados };
  }
}
