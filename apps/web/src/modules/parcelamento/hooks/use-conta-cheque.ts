"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { listarContasCliente, type ContaBancariaCliente } from "../api/parcelamento-api";
import { CHEQUE_VAZIO, type DadosCheque, type ModoContaCheque } from "../lib/cheque";
import { digitoConta, digitoNumeroCheque, digitosAgencia } from "../lib/cheque-digitos";
import type { EstadoCheque } from "../lib/montar-confirmacao";

export interface DonoCheque {
  codigo: string;
  nome: string;
  documento: string;
}

/**
 * Conta do cheque (formas 2 e 3): carrega as contas do cliente (0 → digitar, 1 → preencher,
 * várias → escolher), modo inserindo/editando/selecionado e os dígitos calculados.
 */
export function useContaCheque(open: boolean) {
  const [dados, setDados] = useState<DadosCheque>(CHEQUE_VAZIO);
  const [modo, setModo] = useState<ModoContaCheque>("inserindo");
  const [strCodigoConta, setStrCodigoConta] = useState("");
  const [dono, setDono] = useState<DonoCheque | null>(null);
  const [contasParaEscolher, setContasParaEscolher] = useState<ContaBancariaCliente[]>([]);
  const [escolhendo, setEscolhendo] = useState(false);
  const [carregando, setCarregando] = useState(false);

  const limpar = useCallback(() => {
    setDados(CHEQUE_VAZIO);
    setStrCodigoConta("");
    setModo("inserindo");
  }, []);

  useEffect(() => {
    if (open) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- reinicia a cada abertura
      limpar();
      setDono(null);
      setEscolhendo(false);
    }
  }, [open, limpar]);

  const preencher = useCallback((conta: ContaBancariaCliente) => {
    setDados((d) => ({
      ...d,
      banco: conta.str_codigobanco || "",
      agencia: conta.str_agencia || "",
      agenciaD: conta.str_agencia_digito || "",
      c1: conta.str_c1 || "",
      conta: conta.str_conta || "",
      c2: conta.str_conta_digito || "",
      comp: conta.str_comp || "018",
    }));
    setStrCodigoConta(conta.str_codigoconta || "");
    setModo("selecionado");
    toast.success(`Conta bancária de ${conta.str_nomebanco} carregada.`);
  }, []);

  /** `mostrarTodas`: botão "Trocar conta" (abre a lista mesmo com 1 conta). */
  const carregar = useCallback(
    async (codigoCliente: string | undefined, mostrarTodas = false) => {
      if (!codigoCliente) {
        if (mostrarTodas) toast.error("Cliente não definido.");
        return;
      }
      setCarregando(true);
      try {
        const contas = await listarContasCliente(codigoCliente);
        if (contas.length === 0) {
          if (mostrarTodas) toast.error("O cliente não possui contas bancárias cadastradas.");
          else limpar();
        } else if (contas.length === 1 && !mostrarTodas) {
          preencher(contas[0]!);
        } else {
          setContasParaEscolher(contas);
          setEscolhendo(true);
        }
      } catch {
        if (mostrarTodas) toast.error("Não foi possível carregar as contas bancárias.");
        else limpar();
      } finally {
        setCarregando(false);
      }
    },
    [limpar, preencher],
  );

  const novaConta = useCallback(() => {
    limpar();
    toast.info("Preencha os dados para cadastrar uma nova conta bancária.");
  }, [limpar]);

  const alternarEdicao = useCallback(() => setModo((m) => (m === "editando" ? "selecionado" : "editando")), []);

  const campos = {
    setBanco: (banco: string) => setDados((d) => ({ ...d, banco, ...digitosAgenciaParcial(d.comp, banco, d.agencia) })),
    setComp: (comp: string) => setDados((d) => ({ ...d, comp: comp.replace(/\D/g, "").slice(0, 3) })),
    setAgencia: (agencia: string) => setDados((d) => ({ ...d, agencia: agencia.replace(/\D/g, "").slice(0, 4) })),
    sairAgencia: () => setDados((d) => (d.agencia && d.banco ? { ...d, ...digitosAgencia(d.comp, d.banco, d.agencia) } : d)),
    setConta: (conta: string) => setDados((d) => ({ ...d, conta: conta.replace(/\D/g, "").slice(0, 10) })),
    sairConta: () => setDados((d) => (d.conta ? { ...d, ...digitoConta(d.conta) } : d)),
    setNumero: (numero: string) => setDados((d) => ({ ...d, numero: numero.replace(/\D/g, "").slice(0, 6) })),
    sairNumero: () => setDados((d) => (d.numero ? { ...d, ...digitoNumeroCheque(d.numero) } : d)),
  };

  const estado: EstadoCheque = { dados, modo, strCodigoConta, codigoDono: dono?.codigo ?? "" };
  /** Conta já cadastrada e não em edição: banco/agência/conta travados (o nº do cheque continua livre). */
  const contaTravada = !!strCodigoConta && modo !== "editando";

  return {
    dados,
    modo,
    strCodigoConta,
    contaTravada,
    dono,
    setDono,
    carregando,
    contasParaEscolher,
    escolhendo,
    setEscolhendo,
    carregar,
    preencher,
    limpar,
    novaConta,
    alternarEdicao,
    estado,
    ...campos,
  };
}

/** Trocar o banco recalcula D e C1 se já houver agência (o legado fazia o mesmo). */
function digitosAgenciaParcial(comp: string, banco: string, agencia: string) {
  if (!agencia) return {};
  return digitosAgencia(comp, banco, agencia);
}

export type ContaCheque = ReturnType<typeof useContaCheque>;
