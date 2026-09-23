export function brl(value: number | string | null | undefined): string {
  const n = typeof value === "string" ? Number(value) : (value ?? 0);
  return n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export function dt(value: string | null | undefined): string {
  if (!value) return "—";
  return new Date(value).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "medium" });
}

export function hm(value: string | null | undefined): string {
  if (!value) return "—";
  return new Date(value).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}

export function countdown(target: string | null | undefined, now: number): string {
  if (!target) return "—";
  const diff = new Date(target).getTime() - now;
  if (diff <= 0) return "00:00:00";
  const s = Math.floor(diff / 1000);
  const pad = (v: number) => String(v).padStart(2, "0");
  return `${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
}

export function relative(value: string | null | undefined): string {
  if (!value) return "nunca";
  const diff = Date.now() - new Date(value).getTime();
  const s = Math.floor(diff / 1000);
  if (s < 60) return `há ${s}s`;
  if (s < 3600) return `há ${Math.floor(s / 60)}min`;
  if (s < 86400) return `há ${Math.floor(s / 3600)}h`;
  return `há ${Math.floor(s / 86400)}d`;
}

/** Identificador de requisição do cliente — base da idempotência. */
export function clientRequestId(): string {
  return `req_${crypto.randomUUID()}`;
}

/** Mapeia códigos de erro do backend para mensagens de operação. */
const ERROR_MESSAGES: Record<string, string> = {
  DRAW_CLOSED: "O concurso está encerrado.",
  DRAW_NOT_STARTED: "O concurso ainda não começou.",
  DRAW_NOT_FOUND: "Concurso não encontrado.",
  AMOUNT_OUT_OF_RANGE: "Valor fora dos limites da modalidade.",
  INVALID_SELECTION_COUNT: "Quantidade de dezenas incorreta.",
  DUPLICATE_NUMBERS: "Há dezenas repetidas.",
  NUMBER_OUT_OF_RANGE: "Dezena fora do intervalo permitido.",
  INVALID_BET_TYPE: "Tipo de aposta não configurado.",
  INVALID_NUMBER_FORMAT: "Número com quantidade de dígitos inválida.",
  INVALID_GROUP: "Grupo fora do intervalo configurado.",
  INVALID_POSITION: "Posição inválida.",
  MODALITY_NOT_AUTHORIZED: "Modalidade não habilitada para esta jurisdição.",
  TERMINAL_BLOCKED: "Terminal bloqueado.",
  TERMINAL_NOT_FOUND: "Terminal não encontrado.",
  FORBIDDEN: "Você não tem permissão para esta operação.",
  INVALID_STATE: "Operação inválida para o estado atual do concurso.",
  RESULT_IMMUTABLE: "Resultado publicado não pode ser alterado.",
};

export function friendlyError(message: string | undefined | null): string {
  if (!message) return "Não foi possível concluir a operação.";
  for (const [code, text] of Object.entries(ERROR_MESSAGES)) {
    if (message.includes(code)) return text;
  }
  if (message.toLowerCase().includes("failed to fetch"))
    return "Servidor indisponível. A aposta não foi registrada.";
  return message.replace(/^.*?:\s*/, "");
}
