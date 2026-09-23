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



/*

// Conexão via Rede/IP

import { TerminalConfig, BilheteBichoPrint } from './integrations/supabase/types';

export const enviarDadosParaMaquininha = async (
  config: TerminalConfig,
  bilhete: BilheteBichoPrint
): Promise<{ sucesso: boolean; mensagem: string; jsonGerado?: any }> => {

  // 1. Monta o JSON exatamente no formato que o SDK dele exige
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

  try {
    // 2. DISPARO REAL: Envia o JSON direto para o endereço de IP da Maquininha na rede local
    // (Substitua o IP abaixo pelo IP real que a maquininha dele mostrar na tela)
    const ipDaMaquina = "1192.168.1.50"; // Exemplo de IP local da máquina
    const resposta = await fetch(`http://${ipDaMaquina}:8080/imprimir`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(jsonDeEnvioReal)
    });

    if (resposta.ok) {
      return {
        sucesso: true,
        mensagem: `Bilhete enviado com sucesso para a bobina física do terminal!`,
        jsonGerado: jsonDeEnvioReal
      };
    } else {
      return { sucesso: false, mensagem: `A maquininha recusou o bilhete (Código: ${resposta.status})` };
    }

  } catch (error) {
    return { 
      sucesso: false, 
      mensagem: "Não foi possível conectar à máquina. Verifique se ela está na mesma rede Wi-Fi do computador." 
    };
  }
};

*/





/*

// conexão via bluetooth

import { TerminalConfig, BilheteBichoPrint } from './integrations/supabase/types';

export const enviarDadosParaMaquininha = async (
  config: TerminalConfig,
  bilhete: BilheteBichoPrint
): Promise<{ sucesso: boolean; mensagem: string; jsonGerado?: any }> => {

  try {
    // 1. Solicita a conexão Bluetooth diretamente pelo navegador do computador
    // @ts-ignore
    const dispositivo = await navigator.bluetooth.requestDevice({
      filters: [{ services: ['00001101-0000-1000-8000-00805f9b34fb'] }] // Canal Serial Padrão SPP
    });
    
    const server = await dispositivo.gatt.connect();
    const service = await server.getPrimaryService('00001101-0000-1000-8000-00805f9b34fb');
    const characteristic = await service.getCharacteristic('00001101-0000-1000-8000-00805f9b34fb');

    // 2. Monta o texto visual que vai sair na bobina de papel
    const textoCupom = 
      `================================\n` +
      `        BANCA DE LOTERIA        \n` +
      `================================\n` +
      `BILHETE: ${bilhete.bilhete_id}\n` +
      `CONCURSO: ${bilhete.concurso_id}\n` +
      `DATA: ${bilhete.data_hora}\n` +
      `--------------------------------\n` +
      `MODALIDADE: ${bilhete.modalidade}\n` +
      `JOGO: ${bilhete.palpite_numeros}\n` +
      `VALOR: R$ ${bilhete.valor_jogado.toFixed(2)}\n` +
      `--------------------------------\n` +
      `HASH: ${bilhete.hash_autenticacao.substring(0, 20)}...\n` +
      `================================\n\n\n`;

    // 3. Converte o texto em bytes e envia para a máquina via Bluetooth
    const encoder = new TextEncoder();
    await characteristic.writeValue(encoder.encode(textoCupom));

    return { sucesso: true, Association: "Conectado", mensagem: "Impressão enviada via Bluetooth!" };

  } catch (error) {
    return { sucesso: false, mensagem: "Falha ao parear ou enviar dados via Bluetooth." };
  }
};

*/