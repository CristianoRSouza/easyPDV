/**
 * Emitente da loja: desde a migração 0005 razão social, CNPJ, IE, CRT, endereço e ambiente da NFC-e
 * vêm do emitente ATIVO de `public.nfce_issuer_config` (view `pdv.store_profile`), mantido pelo
 * EasyFood Manager. `pdv.stores` continua só como âncora das FKs (terminais, caixas, NFC-e).
 */
export const MSG_SEM_EMITENTE =
  "Nenhum emitente ativo cadastrado para a loja. Cadastre e ative o emitente NFC-e no EasyFood Manager.";

/** Linha de `pdv.store_profile`. */
export interface PerfilDaLoja {
  legal_name: string;
  trade_name: string | null;
  tax_id: string;
  state_registration: string | null;
  crt: number | null;
  street: string | null;
  street_number: string | null;
  complement: string | null;
  district: string | null;
  city_code: number | null;
  city_name: string | null;
  state_abbreviation: string | null;
  state_code: number | null;
  zip_code: string | null;
  phone: string | null;
  nfce_environment: "production" | "homologation";
  nfce_series: number;
}
