import type { Knex } from 'knex';
import type { Answer, AnswerInput } from '../../../shared/answers.js';
import { HttpError } from '../errors.js';

/** Everything that touches the `answers` table. */
export class AnswerModel {
    constructor(private readonly db: Knex) {}

    async list(): Promise<Answer[]> {
        return this.db<Answer>('answers').orderBy('utc_created_on');
    }

    async create(input: AnswerInput): Promise<Answer> {
        const [answer] = await this.db<Answer>('answers')
            .insert(input).returning('*');
        return answer;
    }

    async update(id: string, changes: Partial<AnswerInput>): Promise<Answer> {
        const [answer] = await this.db('answers').where({ id }).update({
            ...changes, utc_updated_on: this.db.fn.now()
        }).returning('*');
        if (!answer) {
            throw new HttpError('notFound', 404);
        }
        return answer;
    }

    async remove(id: string): Promise<void> {
        if (!await this.db('answers').where({ id }).delete()) {
            throw new HttpError('notFound', 404);
        }
    }
}
