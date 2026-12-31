import type { ChatEvent, ChatInput } from '@shared/chat';

export async function ask(
    chatId: string,
    input: ChatInput | null,
    onEvent: (event: ChatEvent) => void
): Promise<boolean> {
    const response = await fetch(`/api/chats/${chatId}/messages`, input ? {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input)
    } : undefined);
    if (!response.ok || !response.body) {
        const { code = 'internal', detail = '' } = await response.json()
            .catch(() => ({}));
        onEvent({ type: 'error', code, detail });
        return false;
    }

    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
    let rest = '';
    let finished = false;
    for (
        let chunk = await reader.read(); !chunk.done; chunk = await reader.read()
    ) {
        const lines = (rest + chunk.value).split('\n');
        rest = lines.pop() ?? '';
        for (const line of lines.filter(Boolean)) {
            const event = JSON.parse(line) as ChatEvent;
            finished ||= !['doing', 'step'].includes(event.type);
            onEvent(event);
        }
    }
    if (!finished) {
        onEvent({ type: 'error', code: 'network', detail: '' });
    }
    return true;
}
