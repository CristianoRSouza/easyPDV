import { fireEvent, render, screen } from "@testing-library/react";
import type { Pagamento } from "../lib/mapear-pagamento";
import { PaymentCardRenderer } from "./PaymentCardRenderer";

const parcela = (n: number, extra: Partial<Pagamento> = {}): Pagamento => ({
  id: `2-A${n}-${n}`,
  tipo: "outro",
  codigoForma: 5,
  descricao: "PRAZO",
  valorCentavos: 3334,
  itemFormaPagto: 2,
  codigoAReceber: `A${n}`,
  itemParcela: 2,
  strParcela: `0${n}/03`,
  prazo: 30 * n,
  dataVencimento: `2027-0${n}-10`,
  numeroDocumento: "",
  numeroDocumentoDigito: "",
  nossoNumero: "",
  banco: { codContaBancaria: 0, codigoBanco: "", agencia: "", conta: "", nome: "" },
  tef: { nsu: "", autorizacao: "", descricaoDCP: "", operadora: "", adquirente: "", tefVinculado: "" },
  cheque: null,
  delivery: null,
  ...extra,
});

describe("PaymentCardRenderer", () => {
  it("agrupa as parcelas do lançamento; a lixeira do grupo manda a 1ª parcela", () => {
    const onExcluir = vi.fn();
    const onEditar = vi.fn();
    const dinheiro = parcela(1, { id: "1-X-0", tipo: "dinheiro", codigoForma: 1, descricao: "DINHEIRO", itemParcela: 1, itemFormaPagto: 1, valorCentavos: 1000, codigoAReceber: "X" });
    render(<PaymentCardRenderer pagamentos={[parcela(1), parcela(2), parcela(3), dinheiro]} onEditar={onEditar} onExcluir={onExcluir} />);

    expect(screen.getAllByTestId("grupo-parcelas")).toHaveLength(1);
    expect(screen.getByText("PRAZO Parcelado em 3x R$ 33,34")).toBeInTheDocument();
    expect(screen.getByText(/Total: R\$ 100,02/)).toBeInTheDocument();
    expect(screen.getByText(/Primeiro vencimento: 10\/01\/2027/)).toBeInTheDocument();
    // Dinheiro: cartão solto, sem lápis.
    expect(screen.queryByRole("button", { name: "Editar DINHEIRO" })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Ver parcelas" }));
    expect(screen.getAllByTestId("cartao-pagamento")).toHaveLength(4);
    fireEvent.click(screen.getAllByRole("button", { name: "Editar PRAZO" })[1]!);
    expect(onEditar).toHaveBeenCalledWith(expect.objectContaining({ codigoAReceber: "A2" }));

    fireEvent.click(screen.getByRole("button", { name: "Excluir PRAZO" }));
    expect(onExcluir).toHaveBeenCalledWith(expect.objectContaining({ codigoAReceber: "A1" }));
  });
});
