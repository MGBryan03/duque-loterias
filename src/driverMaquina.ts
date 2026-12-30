import type { TerminalConfig, BilheteBichoPrint } from "./integrations/supabase/types";

/**
 * SIMULAÇÃO DEMO de driver de maquininha — NÃO é integração real.
 *
 * Desativada em produção: em build de produção esta função sempre falha
 * e nada é enviado/impresso. Em desenvolvimento, apenas monta o JSON de
 * exemplo e o registra no console, deixando claro que é simulação.
 * A integração real com hardware é responsabilidade do aplicativo do
 * terminal, fora deste portal administrativo web.
 */
export const enviarDadosParaMaquininha = async (
  config: TerminalConfig,
  bilhete: BilheteBichoPrint,
): Promise<{ sucesso: boolean; mensagem: string; jsonGerado?: unknown }> => {
  if (import.meta.env.PROD) {
    return {
      sucesso: false,
      mensagem: "Impressão desativada neste portal. Nenhum bilhete foi enviado ou impresso.",
    };
  }

  const jsonDemo = {
    demo: true,
    credenciais_dispositivo: {
      serial: config.serial_maquina,
      sdk_driver: config.sdk_identificador,
      timestamp_solicitacao: new Date().toISOString(),
    },
    dados_do_jogo: {
      id_cupom: bilhete.bilhete_id,
      id_sorteio: bilhete.concurso_id,
      data_emissao: bilhete.data_hora,
      tipo_aposta: bilhete.modalidade,
      palpite: bilhete.palpite_numeros,
      valor_total: bilhete.valor_jogado,
    },
  };

  console.log("[DEMO driverMaquina] JSON de simulação (nada foi impresso):", jsonDemo);

  return {
    sucesso: true,
    mensagem: "DEMO: simulação concluída. Nenhum bilhete real foi enviado ou impresso.",
    jsonGerado: jsonDemo,
  };
};
