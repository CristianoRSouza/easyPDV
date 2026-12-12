/** Falha de infraestrutura (rede, BFF, sessão). Erro de negócio da API não vira exceção: vem no corpo. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}
