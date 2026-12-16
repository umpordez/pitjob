import type { Knex } from 'knex';
import type {
    Chat as ShownChat, ChatMessage, ChatStep
} from '../../../shared/chat.js';
import { HttpError } from '../errors.js';

/** Whether it is being answered is not saved: see agent/answers.ts. */
type Chat = Omit<ShownChat, 'working'>;

/** The tables `chats` and `chat_messages`. */
export class ChatModel {
    constructor(private readonly db: Knex) {}

    async list(limit: number): Promise<Chat[]> {
        return this.db<Chat>('chats')
            .orderBy('utc_updated_on', 'desc').limit(limit);
    }

    async create(): Promise<Chat> {
        const [chat] = await this.db<Chat>('chats').insert({}).returning('*');
        return chat;
    }

    async get(id: string): Promise<Chat> {
        const chat = await this.db<Chat>('chats').where({ id }).first();
        if (!chat) {
            throw new HttpError('notFound', 404);
        }
        return chat;
    }

    async messages(id: string): Promise<ChatMessage[]> {
        return this.db('chat_messages').where({ chat_id: id })
            .orderBy('utc_created_on');
    }

    async add(
        id: string, role: ChatMessage['role'], text: string,
        steps: ChatStep[] = []
    ): Promise<ChatMessage> {
        const [message] = await this.db('chat_messages').insert({
            chat_id: id, role, text, steps: JSON.stringify(steps)
        }).returning('*');
        await this.db('chats').where({ id }).update({
            title: this.db.raw("coalesce(nullif(title, ''), ?)", [
                text.replace(/\s+/g, ' ').slice(0, 80)
            ]),
            utc_updated_on: this.db.fn.now()
        });
        return message;
    }

    async remove(id: string): Promise<void> {
        if (!await this.db('chats').where({ id }).delete()) {
            throw new HttpError('notFound', 404);
        }
    }
}
