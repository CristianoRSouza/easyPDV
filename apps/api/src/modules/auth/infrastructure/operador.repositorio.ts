import { Injectable } from "@nestjs/common";
import { DbService, type Sql } from "../../../db/db.service";

export interface OperadorRow {
  id: number;
  code: number;
  name: string;
  is_active: boolean;
  badge_code: string | null;
  skip_double_release: boolean;
  last_access_at: Date | null;
  access_level_code: number;
  access_level_description: string;
  access_level_rank: number;
}

const COLUNAS = `o.id, o.code, o.name, o.is_active, o.badge_code, o.skip_double_release, o.last_access_at,
       al.code as access_level_code, al.description as access_level_description, al.rank as access_level_rank`;

/** Operadores (`pdv.operators`). AuthModule exporta: liberação e caixa também usam. */
@Injectable()
export class OperadorRepositorio {
  constructor(private readonly db: DbService) {}

  porCodigo(code: number, sql: Sql = this.db): Promise<OperadorRow | null> {
    return sql.one<OperadorRow>(
      `select ${COLUNAS} from pdv.operators o join pdv.access_levels al on al.id = o.access_level_id where o.code = $1`,
      [code],
    );
  }

  /** Foto em base64 (`""` sem foto), como o `STR_FOTO` do legado. */
  async fotoBase64(code: number): Promise<string> {
    const r = await this.db.one<{ foto: string | null }>(
      `select encode(photo, 'base64') as foto from pdv.operators where code = $1`,
      [code],
    );
    return (r?.foto ?? "").replace(/\s+/g, "");
  }

  /** Confere a senha com o bcrypt do pgcrypto. Nunca traz o hash para a aplicação. */
  async senhaConfere(code: number, senha: string, sql: Sql = this.db): Promise<boolean> {
    const r = await sql.one<{ ok: boolean }>(
      `select (password_hash = crypt($2, password_hash)) as ok from pdv.operators where code = $1`,
      [code, senha],
    );
    return r?.ok === true;
  }

  async registrarAcesso(code: number, sql: Sql = this.db): Promise<void> {
    await sql.query(`update pdv.operators set last_access_at = now() where code = $1`, [code]);
  }

  /** Operadores ativos com nível de acesso de rank >= `rankMinimo` (quem pode liberar). */
  liberadores(rankMinimo: number, sql: Sql = this.db): Promise<OperadorRow[]> {
    return sql.query<OperadorRow>(
      `select ${COLUNAS} from pdv.operators o join pdv.access_levels al on al.id = o.access_level_id
        where o.is_active and al.rank >= $1
        order by o.code`,
      [rankMinimo],
    );
  }
}
