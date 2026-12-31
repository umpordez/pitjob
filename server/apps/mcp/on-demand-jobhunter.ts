import type { Knex } from 'knex';
import type { Hunt, HuntInput } from '#shared/hunts.js';
import { Jobhunter } from '#core/apps/jobhunter.js';
import { HttpError } from '#core/errors.js';
import { SettingsModel } from '#core/models/settings.js';
import { errorText } from '#core/util.js';
import { Keeper } from '../shared/keeper.js';

export class OnDemandJobhunter {
    private keeper: Keeper | undefined;

    constructor(
        private readonly db: Knex,
        private readonly url: string | undefined,
        private readonly port: number
    ) {}

    async start(input: HuntInput): Promise<Hunt> {
        this.keeper ??= await this.makeKeeper();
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

    private async makeKeeper(): Promise<Keeper> {
        const { id } = await new SettingsModel(this.db).get();
        return new Keeper(new Jobhunter(this.port, id), this.url);
    }
}
