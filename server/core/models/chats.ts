import type { Knex } from 'knex';
import type {
    Chat as ShownChat, ChatMessage, ChatStep
} from '#shared/chat.js';
import { oneLine } from '#shared/parser/clean.js';
import { HttpError } from '../errors.js';
import { first } from '../util.js';

type Chat = Omit<ShownChat, 'working'>;

export class ChatModel {
    constructor(private readonly db: Knex) {}

    async list(limit: number): Promise<Chat[]> {
        return this.db<Chat>('chats')
            .orderBy('utc_updated_on', 'desc').limit(limit);
    }

    async create(): Promise<Chat> {
        return first(
            await this.db<Chat>('chats').insert({}).returning('*')
        );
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
                oneLine(text).slice(0, 80)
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
