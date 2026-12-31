import type { Knex } from 'knex';
import type { AuditEvent, AuditKind } from '#shared/audit.js';
import { logStep } from './log.js';
import { AuditModel, type NewAudit } from './models/audit.js';
import { errorText } from './util.js';

let audit: AuditModel | undefined;

export function auditTo(db: Knex): void {
    audit = new AuditModel(db);
}

async function saveWhenOn(entry: NewAudit): Promise<void> {
    try {
        if (await audit?.isOn()) {
            await audit?.add(entry);
        }
    } catch (err) {
        console.error('[audit] not kept', err);
    }
}

export interface Operation {
    kind: AuditKind;
    event: AuditEvent;
    source: string;
    what: string;
    request: string;
    clean?: (text: string) => string;
}

export interface Seen {
    what: string;
    outcome: string;
    hasFailed: boolean;
    error: string;
    response: string;
}

export async function track<T>(
    { kind, event, source, what, request, clean = text => text }: Operation,
    work: (seen: Seen) => Promise<T>
): Promise<T> {
    const since = performance.now();
    const seen: Seen = {
        what, outcome: 'done', hasFailed: false, error: '', response: ''
    };
    try {
        return await work(seen);
    } catch (err) {
        Object.assign(seen, {
            outcome: 'failed', hasFailed: true, error: errorText(err)
        });
        throw err;
    } finally {
        const seconds = ((performance.now() - since) / 1000).toFixed(2);
        const summary = clean(`${seen.what} : ${seen.outcome} ${seconds}s`);
        logStep(source, summary);
        void saveWhenOn({
            kind,
            name: `${event}${seen.hasFailed ? 'Failed' : 'Succeeded'}`,
            source,
            summary,
            error: clean(seen.error),
            request: clean(request),
            response: clean(seen.response)
        });
    }
}
