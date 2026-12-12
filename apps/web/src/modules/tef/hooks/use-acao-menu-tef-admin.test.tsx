import { act, fireEvent, render, screen } from "@testing-library/react";
import { useAcoesMenu } from "@/modules/pdv/hooks/acoes-menu";
import { Provedores, ambienteTef, semEsperas } from "../test-utils";
import { useAcaoMenuTefAdmin } from "./use-acao-menu-tef-admin";

vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn(), warning: vi.fn() } }));
afterEach(() => vi.unstubAllGlobals());

function Tela() {
  const dialogo = useAcaoMenuTefAdmin();
  const { acoes } = useAcoesMenu();
  const acao = acoes["tef-admin"];
  return (
    <>
      <button type="button" disabled={!acao?.habilitada} onClick={() => acao?.executar()}>
        Administrativo TEF
      </button>
      {dialogo}
    </>
  );
}

describe("useAcaoMenuTefAdmin", () => {
  it("registra a ação no menu e abre o diálogo", async () => {
    semEsperas();
    vi.stubGlobal("fetch", vi.fn(ambienteTef().fetchImpl));
    render(
      <Provedores>
        <Tela />
      </Provedores>,
    );
    const botao = screen.getByRole("button", { name: "Administrativo TEF" });
    expect(botao).toBeEnabled();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    await act(async () => fireEvent.click(botao));
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    expect(await screen.findByText("Pinpad PPC930 conectado")).toBeInTheDocument();
  });
});
