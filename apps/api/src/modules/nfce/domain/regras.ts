/**
 * Regras fiscais puras da NFC-e: justificativa e prazo de cancelamento, certificado, vigência do
 * NCM, documento do consumidor, tipo de impressão e textos de tempo. Sem I/O.
 */

export const FUSO_LOJA = "America/Sao_Paulo";
/** Prazo de cancelamento da NFC-e após a autorização (regra nacional da SEFAZ). Ver api-modulos-3.md. */
export const PRAZO_CANCELAMENTO_MINUTOS = 30;
/** Antecedência com que o /nfce/verificar passa a avisar do vencimento do certificado. */
export const DIAS_ALERTA_CERTIFICADO = 30;
export const JUSTIFICATIVA_MIN = 15;
export const JUSTIFICATIVA_MAX = 255;

// ---------------------------------------------------------------------------------------------
// Datas no fuso da loja

function partesSP(d: Date) {
  const f = new Intl.DateTimeFormat("en-CA", {
    timeZone: FUSO_LOJA,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });
  const p = Object.fromEntries(f.formatToParts(d).map((x) => [x.type, x.value]));
  return { ano: p.year, mes: p.month, dia: p.day, hora: p.hour, minuto: p.minute, segundo: p.second };
}

/** "YYYY-MM-DD" no fuso da loja. */
export function dataLocal(d: Date): string {
  const p = partesSP(d);
  return `${p.ano}-${p.mes}-${p.dia}`;
}

/** "dd/mm/aaaa" no fuso da loja. */
export function dataBr(d: Date): string {
  const p = partesSP(d);
  return `${p.dia}/${p.mes}/${p.ano}`;
}

/** "dd/mm/aaaa hh:mm:ss" no fuso da loja. */
export function dataHoraBr(d: Date): string {
  const p = partesSP(d);
  return `${p.dia}/${p.mes}/${p.ano} ${p.hora}:${p.minuto}:${p.segundo}`;
}

/** "AAMM" da emissão, no fuso da loja (vai na chave de acesso). */
export function anoMesDaEmissao(d: Date): string {
  const p = partesSP(d);
  return `${p.ano.slice(2)}${p.mes}`;
}

/**
 * Data/hora no formato do XML (TDateTimeUTC): "2026-12-10T14:30:00-03:00". O Brasil não tem
 * horário de verão desde 2019, por isso o deslocamento de São Paulo é fixo em -03:00.
 */
export function dataHoraXml(d: Date): string {
  const p = partesSP(d);
  return `${p.ano}-${p.mes}-${p.dia}T${p.hora}:${p.minuto}:${p.segundo}-03:00`;
}

/** "YYYY-MM-DD" → "dd/mm/aaaa". */
export function isoParaBr(iso: string): string {
  const [a, m, d] = iso.slice(0, 10).split("-");
  return `${d}/${m}/${a}`;
}

function diasEntre(deIso: string, ateIso: string): number {
  return Math.round((Date.parse(`${ateIso}T00:00:00Z`) - Date.parse(`${deIso}T00:00:00Z`)) / 86_400_000);
}

// ---------------------------------------------------------------------------------------------
// Cancelamento

export type Validacao<T> = { ok: true; valor: T } | { ok: false; mensagem: string };

/** Justificativa do cancelamento (xJust): 15 a 255 caracteres, sem contar espaços nas pontas. */
export function validarJustificativa(texto: string | null | undefined): Validacao<string> {
  const valor = (texto ?? "").replace(/\s+/g, " ").trim();
  if (valor.length < JUSTIFICATIVA_MIN) {
    return { ok: false, mensagem: `A justificativa do cancelamento deve ter ao menos ${JUSTIFICATIVA_MIN} caracteres.` };
  }
  if (valor.length > JUSTIFICATIVA_MAX) {
    return { ok: false, mensagem: `A justificativa do cancelamento deve ter no máximo ${JUSTIFICATIVA_MAX} caracteres.` };
  }
  return { ok: true, valor };
}

/** Prazo de cancelamento: até 30 minutos depois da autorização (inclusive). */
export function avaliarPrazoCancelamento(autorizadaEm: Date, agora: Date, limiteMinutos = PRAZO_CANCELAMENTO_MINUTOS) {
  const minutos = Math.floor((agora.getTime() - autorizadaEm.getTime()) / 60_000);
  const dentro = agora.getTime() - autorizadaEm.getTime() <= limiteMinutos * 60_000;
  return { dentro, minutosDecorridos: Math.max(0, minutos), limiteMinutos };
}

// ---------------------------------------------------------------------------------------------
// Certificado

export interface SituacaoCertificado {
  vencido: boolean;
  diasRestantes: number;
  alerta?: string;
}

/** Certificado vale até o fim do dia `validUntil`. Avisa quando faltam `diasAlerta` dias ou menos. */
export function avaliarCertificado(validUntil: string | null, hoje: string, diasAlerta = DIAS_ALERTA_CERTIFICADO): SituacaoCertificado {
  if (!validUntil) return { vencido: true, diasRestantes: -1 };
  const diasRestantes = diasEntre(hoje, validUntil.slice(0, 10));
  if (diasRestantes < 0) return { vencido: true, diasRestantes };
  if (diasRestantes > diasAlerta) return { vencido: false, diasRestantes };
  const quando =
    diasRestantes === 0 ? "vence hoje" : diasRestantes === 1 ? "vence amanhã" : `vence em ${diasRestantes} dias`;
  return {
    vencido: false,
    diasRestantes,
    alerta: `O certificado digital ${quando} (${isoParaBr(validUntil)}).\nProvidencie a renovação para não interromper a emissão de NFC-e.`,
  };
}

// ---------------------------------------------------------------------------------------------
// NCM

export interface NcmCadastrado {
  code: string;
  description: string;
  is_active: boolean;
  valid_from: string | null;
  valid_until: string | null;
}

/** NCM vigente: ativo e com `hoje` dentro de [valid_from, valid_until]. */
export function ncmVigente(n: Pick<NcmCadastrado, "is_active" | "valid_from" | "valid_until">, hoje: string): boolean {
  if (!n.is_active) return false;
  if (n.valid_from && n.valid_from.slice(0, 10) > hoje) return false;
  if (n.valid_until && n.valid_until.slice(0, 10) < hoje) return false;
  return true;
}

/** "22029900" → "2202.99.00". */
export function formatarNcm(ncm: string): string {
  const d = ncm.replace(/\D/g, "");
  if (d.length !== 8) return ncm;
  return `${d.slice(0, 4)}.${d.slice(4, 6)}.${d.slice(6)}`;
}

/** Texto do `data.mensagem` do /nfce/validar-ncm-cadastro. */
export function mensagemNcm(ncm: string, cadastro: NcmCadastrado | null, hoje: string): { ativo: boolean; mensagem: string } {
  const fmt = formatarNcm(ncm);
  if (!cadastro) return { ativo: false, mensagem: `NCM ${fmt} não encontrado na tabela fiscal.` };
  if (ncmVigente(cadastro, hoje)) return { ativo: true, mensagem: `NCM ${fmt} válido: ${cadastro.description}.` };
  if (cadastro.valid_until && cadastro.valid_until.slice(0, 10) < hoje) {
    return { ativo: false, mensagem: `NCM ${fmt} fora de vigência desde ${isoParaBr(cadastro.valid_until)}.` };
  }
  if (cadastro.valid_from && cadastro.valid_from.slice(0, 10) > hoje) {
    return { ativo: false, mensagem: `NCM ${fmt} só entra em vigência em ${isoParaBr(cadastro.valid_from)}.` };
  }
  return { ativo: false, mensagem: `NCM ${fmt} inativo na tabela fiscal.` };
}

// ---------------------------------------------------------------------------------------------
// Documento do consumidor

function dvCpf(base: string): number {
  let soma = 0;
  for (let i = 0; i < base.length; i++) soma += Number(base[i]) * (base.length + 1 - i);
  const r = (soma * 10) % 11;
  return r === 10 ? 0 : r;
}

export function cpfValido(cpf: string): boolean {
  const d = cpf.replace(/\D/g, "");
  if (!/^\d{11}$/.test(d) || /^(\d)\1{10}$/.test(d)) return false;
  return dvCpf(d.slice(0, 9)) === Number(d[9]) && dvCpf(d.slice(0, 10)) === Number(d[10]);
}

function dvCnpj(base: string): number {
  const pesos = base.length === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  const soma = pesos.reduce((a, p, i) => a + p * Number(base[i]), 0);
  const r = soma % 11;
  return r < 2 ? 0 : 11 - r;
}

export function cnpjValido(cnpj: string): boolean {
  const d = cnpj.replace(/\D/g, "");
  if (!/^\d{14}$/.test(d) || /^(\d)\1{13}$/.test(d)) return false;
  return dvCnpj(d.slice(0, 12)) === Number(d[12]) && dvCnpj(d.slice(0, 13)) === Number(d[13]);
}

/** Documento do destinatário: vazio = consumidor não identificado; senão CPF ou CNPJ válido. */
export function validarDocumentoConsumidor(doc: string | null | undefined): Validacao<string | null> {
  const d = (doc ?? "").replace(/\D/g, "");
  if (d === "") return { ok: true, valor: null };
  if (d.length === 11) return cpfValido(d) ? { ok: true, valor: d } : { ok: false, mensagem: "CPF do consumidor inválido." };
  if (d.length === 14) return cnpjValido(d) ? { ok: true, valor: d } : { ok: false, mensagem: "CNPJ do consumidor inválido." };
  return { ok: false, mensagem: "Documento do consumidor deve ser um CPF (11 dígitos) ou CNPJ (14 dígitos)." };
}

// ---------------------------------------------------------------------------------------------
// Impressão

export type TipoImpressao = "completa" | "resumida" | "email" | "nenhuma";
export type ModoImpressaoBanco = "full" | "summary" | "email" | "none";

export const MODO_IMPRESSAO_BANCO: Record<TipoImpressao, ModoImpressaoBanco> = {
  completa: "full",
  resumida: "summary",
  email: "email",
  nenhuma: "none",
};

/** Na emissão: só "completa" e "resumida" mandam o DANFE para a impressora. */
export function danfeNaEmissao(tipo: TipoImpressao): "completa" | "resumida" | null {
  return tipo === "completa" || tipo === "resumida" ? tipo : null;
}

/**
 * No /nfce/imprimir o operador PEDIU a impressão: "resumida" sai resumida e o resto sai completo.
 * O front legado manda "nenhuma" depois de emitir sem impressão (o tipo da emissão), e o clique em
 * "Imprimir" não pode virar "não imprimir".
 */
export function danfeNaReimpressao(tipo: TipoImpressao): "completa" | "resumida" {
  return tipo === "resumida" ? "resumida" : "completa";
}

// ---------------------------------------------------------------------------------------------
// Tempo desde a emissão (NFCeJaEmitidaDialog)

export function tempoDesdeEmissao(emitidaEm: Date, agora: Date): { minutos: number; texto: string } {
  const minutos = Math.max(0, Math.floor((agora.getTime() - emitidaEm.getTime()) / 60_000));
  if (minutos < 1) return { minutos, texto: "menos de 1 minuto" };
  const plural = (n: number, s: string, p: string) => `${n} ${n === 1 ? s : p}`;
  if (minutos < 60) return { minutos, texto: plural(minutos, "minuto", "minutos") };
  const horas = Math.floor(minutos / 60);
  const resto = minutos % 60;
  if (horas < 24) {
    return { minutos, texto: resto ? `${plural(horas, "hora", "horas")} e ${plural(resto, "minuto", "minutos")}` : plural(horas, "hora", "horas") };
  }
  const dias = Math.floor(horas / 24);
  const horasResto = horas % 24;
  return { minutos, texto: horasResto ? `${plural(dias, "dia", "dias")} e ${plural(horasResto, "hora", "horas")}` : plural(dias, "dia", "dias") };
}

// ---------------------------------------------------------------------------------------------
// Consulta pública (QR Code / URL impressa no DANFE)

const URL_CONSULTA_SP = {
  production: "https://www.nfce.fazenda.sp.gov.br/NFCeConsultaPublica",
  homologation: "https://www.homologacao.nfce.fazenda.sp.gov.br/NFCeConsultaPublica",
} as const;

/**
 * URL de consulta da NFC-e por UF. Só SP está cadastrada (a loja do seed é de SP); as outras UFs
 * caem num endereço genérico até o emissor real trazer a tabela oficial de URLs por UF.
 */
export function urlConsultaNfce(uf: string, ambiente: "production" | "homologation"): string {
  if (uf.toUpperCase() === "SP") return URL_CONSULTA_SP[ambiente];
  const sub = ambiente === "homologation" ? "homologacao." : "";
  return `https://${sub}nfce.sefaz.${uf.toLowerCase()}.gov.br/consulta`;
}
