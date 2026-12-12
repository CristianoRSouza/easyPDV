import { Injectable } from "@nestjs/common";
import type { LojaPdvResposta } from "@easypdv/shared";
import { codigoDoTerminal } from "../../../common/auth/terminal";
import type { SessaoDoOperador } from "../../../common/auth/token.service";
import { erroNaFamilia } from "../../catalogo/http/familia";
import { formatarCnpj } from "../domain/documento";
import { MSG_SEM_EMITENTE } from "../domain/emitente";
import { TerminalRepositorio } from "../infrastructure/terminal.repositorio";

export const MSG_SEM_LOJA = "Nenhuma loja local encontrada (str_lojalocal = 'S')";

@Injectable()
export class LojaService {
  constructor(private readonly terminais: TerminalRepositorio) {}

  /**
   * Código da loja do terminal da sessão (sem terminal cadastrado, a loja local) e os dados
   * cadastrais do emitente ativo de `public` (migração 0005). Sem emitente ativo: 404 com orientação.
   */
  async lojaDoPdv(sessao: SessaoDoOperador): Promise<LojaPdvResposta> {
    const loja = await this.terminais.lojaDoTerminal(codigoDoTerminal(sessao));
    if (!loja) throw erroNaFamilia("A", MSG_SEM_LOJA, 404);
    const perfil = await this.terminais.perfilDaLoja();
    if (!perfil) throw erroNaFamilia("A", MSG_SEM_EMITENTE, 404);
    return {
      success: true,
      loja: {
        codigoLoja: loja.code,
        razaoSocial: perfil.legal_name,
        cnpj: formatarCnpj(perfil.tax_id),
        codigocidade: perfil.city_code != null ? String(perfil.city_code) : "",
        cidade: perfil.city_name ?? "",
        estado: perfil.state_abbreviation ?? "",
        cep: perfil.zip_code ?? "",
      },
    };
  }
}
