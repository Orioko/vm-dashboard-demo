const TIMEOUT_MS = 10_000;

// The token is a part of the URL, so errors must never include it.
function telegramError(message, { permanent = false, retryAfterMs } = {}) {
  return Object.assign(new Error(message), { permanent, retryAfterMs });
}

export function createTelegram({ token, chatId = null, apiUrl = 'https://api.telegram.org' }) {
  async function call(method, params = {}) {
    let status;
    let answer;
    try {
      const response = await fetch(`${apiUrl}/bot${token}/${method}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      status = response.status;
      answer = await response.json().catch(() => null);
    } catch (error) {
      throw telegramError(`Telegram is not reachable (${error.cause?.code ?? error.name})`);
    }

    if (answer?.ok) return answer.result;

    const retryAfter = answer?.parameters?.retry_after;
    throw telegramError(`Telegram answered with HTTP ${status}: ${answer?.description ?? 'no description'}`, {
      permanent: status >= 400 && status < 500 && status !== 429,
      retryAfterMs: retryAfter ? retryAfter * 1000 : undefined,
    });
  }

  return {
    call,
    send: (text) => call('sendMessage', { chat_id: chatId, text, link_preview_options: { is_disabled: true } }),
  };
}
