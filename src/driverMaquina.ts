import { promises } from 'dns';
import { TerminalConfig, BilheteBichoPrint } from './integrations/supabase/types';

/**
 * Função simuladora de SDK de apostas.
 * Deixa o sistema pronto para receber qualquer máquina real no futuro
 */

export const enviarDadosParaMaquininha = async (
    config: TerminalConfig,
    bilhete: BilheteBichoPrint
): Promise<{ sucesso: boolean; mensagem: string; jsonGerado?:any }> => {

    //1. Validações de segurança do terminal (Simulação do SDK)
    if (!config.serial_maquina || config.serial_maquina.trim() === '') {
        return {
            sucesso: false,
            mensagem: "Erro do Sistema: Nenhum número SERIAL de máquina foi configurado ou detectado."
        };
    }


    if (!config.chave_ativacao || config.chave_ativacao.trim().length < 6) {
        return {
            sucesso: false,
            mensagem: "Erro de Licença: A CHAVE DE ATIVAÇÃO informada é inválida ou está expirada."
        };
    }


    if (config.status_banca === 'BLOQUEADO') {
        return {
            sucesso: false,
            mensagem: "Erro de Banca: Esta máquina de jogo está BLOQUEADA no painel administrativo."
        };
    }


    //2. Modelo padrão internacional de JSON de apostas (O que o APK vai ler)
    const jsonDeEnvioReal = {
        credenciais_dispositivo: {
            serial: config.serial_maquina,
            sdk_driver: config.sdk_identificador,
            token_autorizacao: config.chave_ativacao,
            timestamp_solicitacao: new Date().toISOString()
        },
        dados_do_jogo: {
            id_cupom: bilhete.bilhete_id,
            id_sorteio: bilhete.concurso_id,
            data_emissao: bilhete.data_hora,
            tipo_aposta: bilhete.modalidade,
            palpite: bilhete.palpite_numeros,
            valor_total: bilhete.valor_jogado,
            assinatura_digital_sha256: bilhete.hash_autenticacao
        }
    };



    //3. Simula o tempo que a maquininha leva para processar e acionar a bobina (1.2 segundos)
    await new Promise((resolve) => setTimeout(resolve, 1200));


    //Exibe o JSON perfeitamente montado no painel de controle do navegador (f12)
    console.log(`[DRIVER MAQUINA - ${config.sdk_identificador}] Enviando JSON estruturado:`, jsonDeEnvioReal);


    return {
        sucesso: true,
        mensagem: `Aposta aceita! SDK ${config.sdk_identificador} acionado para o Serial ${config.serial_maquina}.`,
        jsonGerado: jsonDeEnvioReal
    };
};