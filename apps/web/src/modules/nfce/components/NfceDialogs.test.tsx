import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import type { NfceValidarNcmResposta } from "@easypdv/shared";
import { renderComQuery } from "@/test/render";
import { EmitirNFCeDialog } from "./EmitirNFCeDialog";
import { NFCeJaEmitidaDialog } from "./NFCeJaEmitidaDialog";
import { NFCeSuccessDialog } from "./NFCeSuccessDialog";
import { ValidarNCMDialog } from "./ValidarNCMDialog";

const toast = vi.hoisted(() => ({ error: vi.fn(), success: vi.fn(), info: vi.fn(), warning: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn() }));
vi.mock("@/shared/http/api-client", () => ({ apiClient: api }));

const LOJA = { success: true, loja: { codigoLoja: 1, razaoSocial: "LOJA", cnpj: "1", estado: "SP", cidade: "SAO PAULO", codigocidade: "3550308", cep: "01000000" } };
const UFS = { success: true, statuscode: 200, msgerro: "", data: [{ codigo: 35, sigla: "SP", nome: "São Paulo" }, { codigo: 33, sigla: "RJ", nome: "Rio" }] };
const CIDADES_SP = { success: true, statuscode: 200, msgerro: "", data: [{ str_codigocidade: "3550308", str_estado: "SP", str_cidade: "SAO PAULO", str_cep: "01000000" }] };
const CIDADES_RJ = { success: true, statuscode: 200, msgerro: "", data: [{ str_codigocidade: "3304557", str_estado: "RJ", str_cidade: "RIO DE JANEIRO", str_cep: "20000000" }] };

beforeEach(() => {
  vi.clearAllMocks();
  api.get.mockImplementation(async (path: string) => {
    if (path === "/loja/pdv") return LOJA;
    if (path === "/cbs/uf") return UFS;
    if (path.startsWith("/cidade?uf=SP")) return CIDADES_SP;
    if (path.startsWith("/cidade?uf=RJ")) return CIDADES_RJ;
    if (path.startsWith("/cliente/documento")) {
      return {
        success: true,
        statusCode: 200,
        msgErro: "",
        data: { codigo_cliente: "1-0001", nome_cliente: "ANA SILVA", endereco: "RUA A", numero: "10", bairro: "CENTRO", complemento: "", documento: "52998224725", tipo_docto: "CPF", cep: "20000000", codigo_cidade: "3304557", cidade: "RIO DE JANEIRO", estado: "RJ" },
      };
    }
    throw new Error(`GET inesperado ${path}`);
  });
});

describe("EmitirNFCeDialog", () => {
  it("CPF pelo teclado de toque busca o cliente, e F3 emite resumida com endereço", async () => {
    const onEmitir = vi.fn();
    renderComQuery(<EmitirNFCeDialog open onOpenChange={vi.fn()} alertaCertificado="Vence em 5 dias" onEmitir={onEmitir} onConcluirSemNota={vi.fn()} />);
    expect(screen.getByText("Vence em 5 dias")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByLabelText("UF")).toHaveValue("SP"));

    for (const t of "52998224725") fireEvent.click(screen.getByRole("button", { name: t }));
    expect(screen.getByLabelText("CPF / CNPJ na nota")).toHaveValue("529.982.247-25");
    await waitFor(() => expect(screen.getByLabelText("Nome do cliente")).toHaveValue("ANA SILVA"));
    expect(api.get).toHaveBeenCalledWith("/cliente/documento?doc=52998224725&tipo=CPF");
    expect(toast.success).toHaveBeenCalledWith("Cliente encontrado: ANA SILVA");
    await waitFor(() => expect(screen.getByLabelText("Cidade")).toHaveValue("3304557"));

    fireEvent.click(screen.getByLabelText("Incluir endereço de entrega no cupom"));
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "F3" });
    expect(onEmitir).toHaveBeenCalledWith({
      tipo_impressao: "resumida",
      documento: "52998224725",
      nome_cliente: "ANA SILVA",
      incluir_endereco_entrega: true,
      endereco: "RUA A",
      numero: "10",
      complemento: "",
      bairro: "CENTRO",
      cidade: "RIO DE JANEIRO",
      uf: "RJ",
      cep: "20000000",
      cod_cidade: "3304557",
    });
  });

  it("documento inválido não emite; F6 sem impressão vira 'nenhuma'; concluir sem nota", async () => {
    const onEmitir = vi.fn();
    const onConcluirSemNota = vi.fn();
    renderComQuery(<EmitirNFCeDialog open onOpenChange={vi.fn()} onEmitir={onEmitir} onConcluirSemNota={onConcluirSemNota} />);
    const doc = screen.getByLabelText("CPF / CNPJ na nota");
    fireEvent.change(doc, { target: { value: "52998224724" } });
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Enter" });
    expect(onEmitir).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith("CPF/CNPJ inválido! Verifique o número digitado.");

    fireEvent.change(doc, { target: { value: "" } });
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "F6" });
    expect(onEmitir).toHaveBeenCalledWith({ tipo_impressao: "nenhuma" });

    fireEvent.click(screen.getByRole("button", { name: "Concluir sem NFC-e" }));
    expect(onConcluirSemNota).toHaveBeenCalled();
  });

  it("emitindo mostra o overlay e bloqueia os botões", () => {
    renderComQuery(<EmitirNFCeDialog open emitindo onOpenChange={vi.fn()} onEmitir={vi.fn()} onConcluirSemNota={vi.fn()} />);
    expect(screen.getByText("Emitindo NFC-e...")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Sem impressão/ })).toBeDisabled();
  });
});

const PENDENCIAS: NfceValidarNcmResposta["data"] = {
  n_controlecaixa: 5,
  n_codigocupom: 9,
  n_controleorcamento: 0,
  n_codigoorcamento: 0,
  tem_pendencias: true,
  total_itens_pendentes: 1,
  itens: [
    { n_codigoproduto: 77, str_codigoproduto: "77", str_descricao: "REFRIGERANTE", str_ncm: "0000", n_totalitem: 8.5, n_controlecaixa: 5, n_codigocupom: 9, n_controleorcamento: 0, n_codigoorcamento: 0, n_itemproduto: 1 },
  ],
};

describe("ValidarNCMDialog", () => {
  afterEach(() => vi.useRealTimers());

  it("NCM pendente: digita NCM válido e corrige todos", async () => {
    vi.useFakeTimers();
    api.post.mockImplementation(async (path: string) => {
      if (path === "/nfce/validar-ncm-cadastro") {
        return { success: true, data: { ncm_informado: "22021000", ncm_formatado: "2202.10.00", existe_no_cadastro: true, ativo: true, vigencia_fim: null, mensagem: "NCM válido" } };
      }
      if (path === "/nfce/corrigir-ncm")
        return { success: true, msgErro: "NCM corrigido somente nesta venda. Corrija o cadastro do produto no ERP.", data: { itens_recebidos: 1, itens_atualizados: 1, itens_com_erro: 0 } };
      throw new Error(path);
    });
    const onCorrigido = vi.fn();
    renderComQuery(<ValidarNCMDialog open onOpenChange={vi.fn()} pendencias={PENDENCIAS} onCorrigido={onCorrigido} onProsseguir={vi.fn()} />);

    fireEvent.change(screen.getByLabelText("Novo NCM de REFRIGERANTE"), { target: { value: "22021000" } });
    expect(screen.getByLabelText("Novo NCM de REFRIGERANTE")).toHaveValue("2202.10.00");
    await act(async () => {
      await vi.advanceTimersByTimeAsync(600);
    });
    expect(api.post).toHaveBeenCalledWith("/nfce/validar-ncm-cadastro", { ncm: "22021000" });
    expect(screen.getByText("NCM válido")).toBeInTheDocument();

    vi.useRealTimers();
    fireEvent.click(screen.getByRole("button", { name: /Corrigir todos/ }));
    await waitFor(() => expect(onCorrigido).toHaveBeenCalled());
    expect(api.post).toHaveBeenCalledWith("/nfce/corrigir-ncm", {
      itens: [{ n_codigoproduto: 77, ncm: "22021000", n_controlecaixa: 5, n_codigocupom: 9, n_itemproduto: 1, n_controleorcamento: 0, n_codigoorcamento: 0, n_itemorcamento: 0 }],
    });
    // A API avisa que a correção vale só para a venda (cadastro é do ERP) e o toast mostra o aviso.
    expect(toast.success).toHaveBeenCalledWith("NCMs atualizados", { description: expect.stringMatching(/cadastro do produto no ERP/) });
  });

  it("sem NCM digitado não corrige; prosseguir sem corrigir", () => {
    const onProsseguir = vi.fn();
    renderComQuery(<ValidarNCMDialog open onOpenChange={vi.fn()} pendencias={PENDENCIAS} onCorrigido={vi.fn()} onProsseguir={onProsseguir} />);
    fireEvent.click(screen.getByRole("button", { name: /Corrigir todos/ }));
    expect(api.post).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Prosseguir sem corrigir" }));
    expect(onProsseguir).toHaveBeenCalled();
  });
});

describe("NFCeJaEmitidaDialog", () => {
  const DADOS = { ja_emitida: true, n_controlecaixa: 5, n_codigocupom: 9, numero_nfce: "123", modelo: "65", serie: "1", total_nota: 50, chave_acesso: "3".repeat(44), alerta_certificado: "Certificado vence logo" };

  it("imprime e cancela com justificativa de 15+ caracteres", async () => {
    const onImprimir = vi.fn();
    const onCancelar = vi.fn().mockResolvedValue(true);
    renderComQuery(<NFCeJaEmitidaDialog open onOpenChange={vi.fn()} dados={DADOS} onImprimir={onImprimir} onCancelar={onCancelar} />);
    expect(screen.getByText("123")).toBeInTheDocument();
    expect(screen.getByText("Certificado vence logo")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Imprimir/ }));
    await waitFor(() => expect(onImprimir).toHaveBeenCalled());

    const cancelar = screen.getByRole("button", { name: /Cancelar NFC-e/ });
    fireEvent.change(screen.getByLabelText("Justificativa do cancelamento"), { target: { value: "curta" } });
    expect(cancelar).toBeDisabled();
    expect(screen.getByTestId("contador-justificativa")).toHaveTextContent("5/255 (faltam 10)");
    fireEvent.change(screen.getByLabelText("Justificativa do cancelamento"), { target: { value: "Cliente desistiu da compra " } });
    fireEvent.click(cancelar);
    await waitFor(() => expect(onCancelar).toHaveBeenCalledWith("Cliente desistiu da compra"));

    fireEvent.click(screen.getByRole("button", { name: /E-mail/ }));
    expect(toast.info).toHaveBeenCalledWith("Envio por e-mail em desenvolvimento");
  });
});

describe("NFCeSuccessDialog", () => {
  it("Enter imprime", () => {
    const onImprimir = vi.fn();
    renderComQuery(<NFCeSuccessDialog open onOpenChange={vi.fn()} dados={{ n_controlecaixa: 5, n_codigocupom: 9, msg: "NFC-e emitida com sucesso.", numero_nfe: "321" }} onImprimir={onImprimir} />);
    expect(screen.getByText("NFC-e emitida com sucesso.")).toBeInTheDocument();
    fireEvent.keyDown(screen.getByText("Número: 321"), { key: "Enter" });
    expect(onImprimir).toHaveBeenCalledTimes(1);
  });
});
