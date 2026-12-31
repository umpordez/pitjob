import type { Knex } from 'knex';
import type { Hunt, HuntInput } from '#shared/hunts.js';
import { HttpError } from '#core/errors.js';
import { errorText } from '#core/util.js';
import { findJobhunter, Keeper } from '../shared/keeper.js';

export class OnDemandJobhunter {
    private keeper: Keeper | undefined;

    constructor(
        private readonly db: Knex,
        private readonly url: string | undefined
    ) {}

    async start(input: HuntInput): Promise<Hunt> {
        this.keeper ??= new Keeper(
            await findJobhunter(this.db), this.url
        );
        try {
            await this.keeper.ensure();
        } catch (err) {
            if (err instanceof HttpError) {
                throw err;
            }
            throw new HttpError('hunterDown', 503, errorText(err));
        }
        return this.keeper.jobhunter.start(input);
    }
}
