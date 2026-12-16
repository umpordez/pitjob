import type { ChatEvent, ChatInput } from '@shared/chat';

/**
 * Tells each event of an answer as it comes: of a new message, or of the
 * answer already on its way when there is no `input`. Resolves to
 * whether the server took it: a message it refused is not in the
 * conversation.
 */
export async function ask(
    chatId: string,
    input: ChatInput | null,
    tell: (event: ChatEvent) => void
): Promise<boolean> {
    const response = await fetch(`/api/chats/${chatId}/messages`, input ? {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input)
    } : undefined);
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
            finished ||= !['doing', 'step'].includes(event.type);
            tell(event);
        }
    }
    if (!finished) {
        // The server went away in the middle of the answer.
        tell({ type: 'error', code: 'network', detail: '' });
    }
    return true;
}
