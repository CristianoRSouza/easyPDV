/**
 * Erro de regra de negócio. O filtro global devolve `corpo` como está (cada rota legada tem o
 * seu envelope de erro) com o status HTTP indicado.
 */
export class ErroDoPdv extends Error {
  constructor(
    mensagem: string,
    readonly status = 400,
    readonly corpo: Record<string, unknown> = { success: false, statusCode: status, msgErro: mensagem, erro: mensagem },
  ) {
    super(mensagem);
    this.name = "ErroDoPdv";
  }
}
