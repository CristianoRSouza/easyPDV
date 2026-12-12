import { Injectable } from "@nestjs/common";
import { DbService, type Sql } from "../../../db/db.service";
import type { PerfilDaLoja } from "../domain/emitente";

export interface TerminalRow {
  id: number;
  code: number;
  name: string;
  is_active: boolean;
  nfce_series: number;
  store_id: number;
  store_code: number;
}

/** Âncora da loja em `pdv.stores` (os dados cadastrais vêm de `pdv.store_profile`). */
export interface LojaRow {
  code: number;
}

/** Terminal e loja. Usado também por caixa, catálogo, liberação e auth (LojaModule exporta). */
@Injectable()
export class TerminalRepositorio {
  constructor(private readonly db: DbService) {}

  async porCodigo(code: number, sql: Sql = this.db, travar = false): Promise<TerminalRow | null> {
    return sql.one<TerminalRow>(
      `select t.id, t.code, t.name, t.is_active, t.nfce_series, t.store_id, s.code as store_code
         from pdv.terminals t
         join pdv.stores s on s.id = t.store_id
        where t.code = $1${travar ? " for update of t" : ""}`,
      [code],
    );
  }

  /** Loja do terminal; sem terminal, a loja local (`is_local`), como no legado. */
  async lojaDoTerminal(terminalCode: number): Promise<LojaRow | null> {
    const doTerminal = await this.db.one<LojaRow>(
      `select s.code from pdv.stores s join pdv.terminals t on t.store_id = s.id where t.code = $1`,
      [terminalCode],
    );
    return doTerminal ?? this.db.one<LojaRow>(`select s.code from pdv.stores s where s.is_local`);
  }

  /**
   * Emitente ativo (razão social, CNPJ, endereço, ambiente) lido de `public` pela view
   * `pdv.store_profile`. `null` = nenhum emitente ativo. O PDV tem uma loja só (levantamento §5).
   */
  perfilDaLoja(sql: Sql = this.db): Promise<PerfilDaLoja | null> {
    return sql.one<PerfilDaLoja>(
      `select legal_name, trade_name, tax_id, state_registration, crt, street, street_number, complement, district,
              city_code, city_name, state_abbreviation, state_code, zip_code, phone, nfce_environment, nfce_series
         from pdv.store_profile`,
    );
  }
}
