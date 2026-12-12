import type { SessaoDoOperador } from "../../../common/auth/token.service";
import type { DbService, Sql } from "../../../db/db.service";
import { sessaoDeTeste } from "../../../test/db-de-teste";
import type { Liberacao } from "../application/venda.service";

/**
 * Cenário dos testes do API-2 (venda, pagamento, TEF). Terminais na faixa 200–299, exclusiva
 * deste agente no banco `easypdv_test` compartilhado. Cada chamada encerra (expira) o caixa aberto
 * anterior do terminal e abre um novo — os testes não dependem da ordem.
 */
export async function abrirCaixaDeTeste(
  db: DbService,
  terminalCode: number,
  operadorCode = 1,
): Promise<{ cashSessionId: number; sessao: SessaoDoOperador; terminalId: number }> {
  if (terminalCode < 200 || terminalCode > 299) throw new Error("Use terminais 200–299 nos testes do API-2.");
  const t = await db.one<{ id: number }>(
    `insert into pdv.terminals (store_id, code, name, nfce_series)
     select id, $1::int, 'TESTE API-2 ' || $1::text, $1::int from pdv.stores where code = 1
     on conflict (code) do update set name = excluded.name
     returning id`,
    [terminalCode],
  );
  await db.query(`update pdv.cash_sessions set status = 'expired', closed_at = now() where terminal_id = $1 and status = 'open'`, [t!.id]);
  const cs = await db.one<{ id: number }>(
    `insert into pdv.cash_sessions (terminal_id, operator_id, opening_float)
     select $1, id, 100 from pdv.operators where code = $2 returning id`,
    [t!.id, operadorCode],
  );
  return { cashSessionId: cs!.id, sessao: sessaoDeTeste(terminalCode, operadorCode), terminalId: t!.id };
}

/**
 * Cancela as parcelas em aberto das vendas dos terminais 200–299, para o crédito em uso dos
 * clientes do seed não crescer a cada execução (e não afetar os testes dos outros agentes).
 */
export async function liberarCreditoDeTeste(db: DbService): Promise<void> {
  await db.query(
    `update pdv.payment_installments pi set status = 'cancelled', paid_at = null
       from pdv.sale_payments sp, pdv.sales s, pdv.cash_sessions cs, pdv.terminals t
      where pi.sale_payment_id = sp.id and sp.sale_id = s.id and s.cash_session_id = cs.id and cs.terminal_id = t.id
        and t.code between 200 and 299 and pi.status = 'open'`,
  );
}

/**
 * Dublê da LiberacaoService (dono API-1): guarda as chamadas. Como o real, devolve o ID INTERNO
 * do liberador — com `idLiberacao` finge que foi o CARLOS (código 5), senão o operador da sessão.
 */
export function liberacaoFalsa(): Liberacao & { chamadas: Array<{ codigoOperacao: number; idLiberacao?: number | null; saleId?: number | null }> } {
  const chamadas: Array<{ codigoOperacao: number; idLiberacao?: number | null; saleId?: number | null }> = [];
  return {
    chamadas,
    async registrarUso(tx: Sql, p) {
      chamadas.push({ codigoOperacao: p.codigoOperacao, idLiberacao: p.idLiberacao, saleId: p.saleId });
      const codigo = p.idLiberacao ? 5 : p.sessao.operatorId;
      const op = await tx.one<{ id: number }>(`select id from pdv.operators where code = $1`, [codigo]);
      return { authorizationId: null, releasedByOperatorId: op!.id };
    },
  };
}
