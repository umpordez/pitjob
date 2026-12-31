import {
    createHash, createHmac, randomBytes, randomUUID, timingSafeEqual
} from 'node:crypto';
import fs from 'node:fs';
import { z } from 'zod';

const MINUTE = 60_000;
const ACCESS_LIFE = 60 * MINUTE;
const REFRESH_LIFE = 30 * 24 * 60 * MINUTE;
const ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const CODE_LENGTH = 10;

export const APPS = [
    'https://chatgpt.com', 'https://claude.ai', 'https://claude.com'
];

const grant = z.object({
    id: z.string(),
    name: z.string(),
    client: z.string(),
    write: z.boolean(),
    access: z.string(),
    accessUntil: z.number(),
    refresh: z.string(),
    refreshUntil: z.number(),
    spent: z.string().optional(),
    renewedOn: z.number()
});

const saved = z.object({ secret: z.string(), grants: z.array(grant) });

type Grant = z.infer<typeof grant>;
type Saved = z.infer<typeof saved>;

const client = z.object({
    name: z.string().trim().min(1).max(80).catch('An AI app'),
    redirects: z.array(z.string().max(300).refine(isKnownApp)).min(1).max(5)
});

export type Client = z.infer<typeof client>;

export interface Tokens {
    access_token: string;
    refresh_token: string;
    token_type: 'Bearer';
    expires_in: number;
    scope: string;
}

interface Pending {
    client: string;
    name: string;
    redirect: string;
    challenge: string;
    write: boolean;
    until: number;
}

export class Refused extends Error {
    constructor(readonly code: string, message: string) {
        super(message);
    }
}

const hash = (text: string) =>
    createHash('sha256').update(text).digest('base64url');

const same = (one: string, other: string) =>
    timingSafeEqual(Buffer.from(hash(one)), Buffer.from(hash(other)));

const token = () => randomBytes(32).toString('base64url');

const normalizedCode = (code: string) => code.toUpperCase().replace(/[^A-Z0-9]/g, '');

function newCode(): string {
    const letters = [...randomBytes(CODE_LENGTH)]
        .map(byte => ALPHABET.charAt(byte % ALPHABET.length)).join('');
    return `${letters.slice(0, 5)}-${letters.slice(5)}`;
}

function isKnownApp(address: string): boolean {
    const url = URL.parse(address);
    if (!url || url.hash || url.username || url.password) {
        return false;
    }
    return APPS.includes(url.origin) || (url.protocol === 'http:'
        && ['localhost', '127.0.0.1'].includes(url.hostname));
}

export class Access {
    private code = newCode();
    private readonly pending = new Map<string, Pending>();

    constructor(
        private readonly file: string,
        private readonly tell: (code: string, connected?: string) => void
    ) {
        this.read();
        tell(this.code);
    }

    private read(): Saved {
        if (!fs.existsSync(this.file)) {
            const fresh = { secret: token(), grants: [] };
            this.save(fresh);
            return fresh;
        }
        return saved.parse(JSON.parse(fs.readFileSync(this.file, 'utf8')));
    }

    private save(next: Saved): void {
        const draft = `${this.file}.${randomUUID()}`;
        fs.writeFileSync(draft, JSON.stringify(next, null, 4), {
            mode: 0o600
        });
        fs.renameSync(draft, this.file);
    }

    private sign(text: string): string {
        return createHmac('sha256', this.read().secret)
            .update(text).digest('base64url');
    }

    register(given: { name: unknown; redirects: unknown }): {
        id: string; client: Client;
    } {
        const { success, data } = client.safeParse(given);
        if (!success) {
            throw new Refused('invalid_redirect_uri',
                'Only ChatGPT, Claude and apps on this computer connect');
        }
        const body = Buffer.from(JSON.stringify(data)).toString('base64url');
        return { id: `${body}.${this.sign(body)}`, client: data };
    }

    clientOf(id: string): Client {
        const [body = '', signature = ''] = id.split('.');
        if (!same(signature, this.sign(body))) {
            throw new Refused('invalid_client',
                'pitjob does not know this app. Connect it again');
        }
        return client.parse(
            JSON.parse(Buffer.from(body, 'base64url').toString('utf8'))
        );
    }

    approve(typed: string, asked: {
        client: string; redirect: string; challenge: string; write: boolean;
    }): string | undefined {
        if (!same(normalizedCode(typed), normalizedCode(this.code))) {
            console.warn('[tunnel] someone typed a wrong code');
            return undefined;
        }
        const { name } = this.clientOf(asked.client);
        const code = token();
        this.pending.set(hash(code), {
            ...asked, name, client: hash(asked.client),
            until: Date.now() + MINUTE
        });
        this.code = newCode();
        this.tell(this.code, name);
        return code;
    }

    exchange({ code, client: id, redirect, verifier }: {
        code: string; client: string; redirect: string; verifier: string;
    }): Tokens {
        const key = hash(code);
        const found = this.pending.get(key);
        this.pending.delete(key);
        if (!found || found.until < Date.now() || found.client !== hash(id)
            || found.redirect !== redirect
            || !same(hash(verifier), found.challenge)) {
            throw new Refused('invalid_grant', 'This code is not valid');
        }
        const { name, client: owner, write } = found;
        return this.issue({ id: randomUUID(), name, client: owner, write });
    }

    renew(refresh: string, id: string): Tokens {
        const key = hash(refresh);
        const { grants, secret } = this.read();
        const now = Date.now();
        const stolen = grants.find(({ spent, renewedOn }) =>
            spent === key && now - renewedOn > MINUTE);
        if (stolen) {
            this.save({
                secret, grants: grants.filter(one => one !== stolen)
            });
            console.error(`[tunnel] an old key of ${stolen.name} was used `
                + 'again, so it was disconnected');
        }
        const found = grants.find(one => one.refresh === key);
        if (!found || found.refreshUntil < now || found.client !== hash(id)) {
            throw new Refused('invalid_grant', 'Connect again');
        }
        return this.issue(found, key);
    }

    private issue(
        { id, name, client: owner, write }:
            Pick<Grant, 'id' | 'name' | 'client' | 'write'>,
        spent?: string
    ): Tokens {
        const { secret, grants } = this.read();
        const now = Date.now();
        const access = token();
        const refresh = token();
        this.save({
            secret,
            grants: [
                ...grants.filter(one =>
                    one.id !== id && one.refreshUntil > now),
                {
                    id, name, client: owner, write, spent, renewedOn: now,
                    access: hash(access), accessUntil: now + ACCESS_LIFE,
                    refresh: hash(refresh), refreshUntil: now + REFRESH_LIFE
                }
            ]
        });
        return {
            access_token: access, refresh_token: refresh,
            token_type: 'Bearer', expires_in: ACCESS_LIFE / 1000,
            scope: write ? 'read write' : 'read'
        };
    }

    disconnectAll(): void {
        this.pending.clear();
        this.save({ secret: this.read().secret, grants: [] });
    }

    allowed(access: string): { write: boolean } | undefined {
        const key = hash(access);
        return this.read().grants.find(one =>
            one.access === key && one.accessUntil > Date.now());
    }
}

export function forgetAll(file: string): number {
    if (!fs.existsSync(file)) {
        return 0;
    }
    const { grants } = saved.parse(JSON.parse(fs.readFileSync(file, 'utf8')));
    fs.rmSync(file);
    return grants.length;
}
