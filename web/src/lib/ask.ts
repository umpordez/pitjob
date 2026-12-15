import type { ChatEvent, ChatInput } from '@shared/chat';

/**
 * Sends a message and tells each event of the answer as it comes.
 * Resolves to whether the server took the message: one it refused is
 * not in the conversation.
 */
export async function ask(
    chatId: string,
    input: ChatInput,
    signal: AbortSignal,
    tell: (event: ChatEvent) => void
): Promise<boolean> {
    const response = await fetch(`/api/chats/${chatId}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
        signal
    });
    if (!response.ok || !response.body) {
        const { code = 'internal', detail = '' } = await response.json()
            .catch(() => ({}));
        tell({ type: 'error', code, detail });
        return false;
    }

    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
    let rest = '';
    let finished = false;
    for (;;) {
        const { done, value } = await reader.read();
        if (done) {
            break;
        }
        const lines = (rest + value).split('\n');
        rest = lines.pop() ?? '';
        for (const line of lines.filter(Boolean)) {
            const event = JSON.parse(line) as ChatEvent;
            finished ||= event.type === 'message' || event.type === 'error';
            tell(event);
        }
    }
    if (!finished) {
        // The server went away in the middle of the answer.
        tell({ type: 'error', code: 'network', detail: '' });
    }
    return true;
}
