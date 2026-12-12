import { lerEnv } from "../../config/env";
import type { SessaoDoOperador } from "./token.service";

/**
 * Código do terminal da requisição: o do token (login com `codigo_terminal`) ou, para o front
 * legado que não manda terminal, o `DEFAULT_TERMINAL_ID` — como a configuração do servidor Delphi.
 * É o CÓDIGO (`pdv.terminals.code`), não o id interno.
 */
export function codigoDoTerminal(sessao: Pick<SessaoDoOperador, "terminalId">): number {
  return sessao.terminalId ?? lerEnv().DEFAULT_TERMINAL_ID;
}
