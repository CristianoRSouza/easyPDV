/**
 * Navegação por setas numa grade de `colunas` colunas com `total` itens. Devolve o novo índice
 * ou `null` se a tecla não é de navegação.
 */
export function moverFoco(tecla: string, atual: number, total: number, colunas: number): number | null {
  if (total <= 0) return null;
  const ultimo = total - 1;
  switch (tecla) {
    case "ArrowRight":
      return Math.min(atual + 1, ultimo);
    case "ArrowLeft":
      return Math.max(atual - 1, 0);
    case "ArrowDown":
      return Math.min(atual + colunas, ultimo);
    case "ArrowUp":
      return Math.max(atual - colunas, 0);
    case "Home":
      return 0;
    case "End":
      return ultimo;
    default:
      return null;
  }
}
