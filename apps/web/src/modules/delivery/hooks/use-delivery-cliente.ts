"use client";

import { useCallback, useEffect, useState } from "react";
import { useLoja } from "@/modules/loja/hooks/use-loja";
import { buscarClientesPorTelefone, type ClienteTelefone } from "../api/delivery-api";
import { ENDERECO_VAZIO, formatarTelefone, type EnderecoDelivery, type StatusEndereco } from "../lib/delivery";

/** UF/cidade padrão da loja (o legado repetia este bloco 4×). */
export function useDeliveryDefaultsLoja() {
  const { data: loja } = useLoja();
  return useCallback(
    (e: EnderecoDelivery): EnderecoDelivery =>
      loja?.estado
        ? { ...e, uf: loja.estado, cidade: loja.cidade ?? "", codigoCidade: loja.cidade ? (loja.codigocidade ?? "") : "" }
        : { ...e, uf: "", cidade: "", codigoCidade: "" },
    [loja?.estado, loja?.cidade, loja?.codigocidade],
  );
}

const doCliente = (c: ClienteTelefone): EnderecoDelivery => ({
  codigoCliente: c.codigoCliente ?? "",
  nome: c.nome ?? "",
  endereco: c.endereco ?? "",
  numero: c.numero ?? "",
  bairro: c.bairro?.trim() ?? "",
  complemento: c.complemento ?? "",
  uf: c.estado ?? "",
  cidade: c.cidade ?? "",
  codigoCidade: c.codigoCidade ?? "",
});

export interface ResultadoBusca {
  tipo: "nenhum" | "um" | "varios";
  /** Nome do cliente quando achou exatamente um. */
  nome?: string;
}

/** Telefone, busca do cliente e endereço com o status INSERT/EDIT/BROWSE (telas.md §3.2). */
export function useDeliveryCliente(aberto: boolean) {
  const padraoLoja = useDeliveryDefaultsLoja();
  const [telefone, setTelefoneBruto] = useState("");
  const [endereco, setEndereco] = useState<EnderecoDelivery>(ENDERECO_VAZIO);
  const [status, setStatus] = useState<StatusEndereco>("inserindo");
  const [clientes, setClientes] = useState<ClienteTelefone[]>([]);
  const [buscando, setBuscando] = useState(false);

  useEffect(() => {
    if (!aberto) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reinicia a cada abertura
    setTelefoneBruto("");
    setEndereco(padraoLoja(ENDERECO_VAZIO));
    setStatus("inserindo");
    setClientes([]);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- só na abertura; a loja tardia é tratada abaixo
  }, [aberto]);

  // A loja carregou depois de abrir: aplica UF/cidade padrão sem apagar o que já foi digitado.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- completa o default quando a loja chega
    setEndereco((e) => (e.uf ? e : padraoLoja(e)));
  }, [padraoLoja]);

  const setTelefone = useCallback((v: string) => setTelefoneBruto(formatarTelefone(v)), []);
  const atualizar = useCallback(<K extends keyof EnderecoDelivery>(campo: K, valor: EnderecoDelivery[K]) => {
    setEndereco((e) => ({ ...e, [campo]: valor }));
  }, []);

  /** 0 → endereço vazio (inserir); 1 → preenche (selecionado); vários → lista para escolher. */
  const buscar = useCallback(async (): Promise<ResultadoBusca> => {
    setBuscando(true);
    try {
      const achados = await buscarClientesPorTelefone(telefone);
      if (achados.length === 0) {
        setClientes([]);
        setEndereco(padraoLoja(ENDERECO_VAZIO));
        setStatus("inserindo");
        return { tipo: "nenhum" };
      }
      if (achados.length === 1) {
        setClientes([]);
        const unico = achados[0]!;
        setEndereco(doCliente(unico));
        setStatus("selecionado");
        return { tipo: "um", nome: unico.nome };
      }
      setClientes(achados);
      return { tipo: "varios" };
    } finally {
      setBuscando(false);
    }
  }, [padraoLoja, telefone]);

  const selecionar = useCallback((c: ClienteTelefone) => {
    setEndereco(doCliente(c));
    setStatus("selecionado");
  }, []);

  /** "Nenhum destes" e "Inserir novo": cliente novo com UF/cidade da loja. */
  const inserirNovo = useCallback(() => {
    setEndereco(padraoLoja(ENDERECO_VAZIO));
    setStatus("inserindo");
  }, [padraoLoja]);

  /** Mantém o cliente e limpa o endereço para cadastrar outro. */
  const outroEndereco = useCallback(() => {
    setEndereco((e) => padraoLoja({ ...ENDERECO_VAZIO, codigoCliente: e.codigoCliente, nome: e.nome }));
    setStatus("inserindo");
  }, [padraoLoja]);

  const editar = useCallback(() => setStatus("editando"), []);

  return { telefone, setTelefone, endereco, atualizar, setEndereco, status, clientes, buscando, buscar, selecionar, inserirNovo, outroEndereco, editar };
}
