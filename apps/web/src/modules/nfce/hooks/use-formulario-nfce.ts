"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { useLoja } from "@/modules/loja/hooks/use-loja";
import type { CidadeEscolhida } from "@/modules/delivery/components/UfCidadeSelect";
import { buscarClientePorDocumento } from "../api/nfce-api";
import { soDigitos, tipoDocumento, validarCPFouCNPJ } from "../lib/documento";
import { FORMULARIO_VAZIO, type FormularioNfce } from "../lib/formulario";

/**
 * Estado do formulário de emissão: defaults de UF/cidade/CEP da loja a cada abertura e busca do
 * cliente pelo documento (`/cliente/documento`) quando o CPF/CNPJ completo é válido.
 */
export function useFormularioNfce(aberto: boolean) {
  const { data: loja } = useLoja();
  const [form, setForm] = useState<FormularioNfce>(FORMULARIO_VAZIO);
  /** Nome da cidade a pré-selecionar no `UfCidadeSelect` (loja/cliente só trazem o nome). */
  const [cidadePreferida, setCidadePreferida] = useState("");
  const [buscando, setBuscando] = useState(false);
  const ultimoBuscado = useRef("");

  useEffect(() => {
    if (!aberto) return;
    ultimoBuscado.current = "";
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reinicia a cada abertura com os dados da loja
    setForm({
      ...FORMULARIO_VAZIO,
      uf: loja?.estado ?? "",
      cidade: loja?.cidade ?? "",
      codCidade: loja?.codigocidade ?? "",
      cep: loja?.cep ?? "",
    });
    setCidadePreferida(loja?.cidade ?? "");
  }, [aberto, loja]);

  const alterar = useCallback(<K extends keyof FormularioNfce>(campo: K, valor: FormularioNfce[K]) => {
    setForm((f) => ({ ...f, [campo]: valor }));
  }, []);

  const definirUf = useCallback((uf: string) => setForm((f) => ({ ...f, uf, cidade: "", codCidade: "" })), []);
  const definirCidade = useCallback((c: CidadeEscolhida | null) => {
    setForm((f) => ({ ...f, cidade: c?.nome ?? "", codCidade: c?.codigo ?? "", cep: c?.cep && !soDigitos(f.cep) ? c.cep : f.cep }));
  }, []);

  // Documento completo e válido → busca o cliente (uma vez por documento).
  const documento = soDigitos(form.cpfCnpj);
  useEffect(() => {
    const tipo = tipoDocumento(documento);
    if (!aberto || !tipo || !validarCPFouCNPJ(documento) || ultimoBuscado.current === documento) return;
    ultimoBuscado.current = documento;
    let vivo = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- indicador da busca assíncrona
    setBuscando(true);
    buscarClientePorDocumento(documento, tipo)
      .then((c) => {
        if (!vivo || !c) return;
        setForm((f) => ({
          ...f,
          nomeCliente: c.nome_cliente,
          endereco: c.endereco,
          numero: c.numero,
          bairro: c.bairro,
          complemento: c.complemento,
          cep: c.cep,
          uf: c.estado,
          cidade: c.cidade,
          codCidade: c.codigo_cidade,
        }));
        setCidadePreferida(c.cidade);
        toast.success(`Cliente encontrado: ${c.nome_cliente}`);
      })
      .catch(() => undefined) // sem cliente: mantém o que está (como o legado)
      .finally(() => vivo && setBuscando(false));
    return () => {
      // Busca interrompida (StrictMode, troca de documento): permite refazer.
      vivo = false;
      ultimoBuscado.current = "";
      setBuscando(false);
    };
  }, [aberto, documento]);

  return { form, alterar, definirUf, definirCidade, cidadePreferida, buscando };
}
