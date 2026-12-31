import express, { Router, type Response } from 'express';
import { z } from 'zod';
import { APPS, Refused, type Access } from './access.js';
import { askPage, policyFor } from './page.js';

const MAX_BODY = '16kb';
const RESOURCE_PATH = '/.well-known/oauth-protected-resource';

export const FORMS = ['/authorize', '/token'];

export interface Share {
    address: string;
    access: Access;
    canWrite: boolean;
}

const registration = z.object({
    client_name: z.unknown(), redirect_uris: z.unknown()
});

const typed = z.object({
    code: z.string().max(40), write: z.literal('on').optional()
});

function refuse(res: Response, err: unknown): void {
    if (!(err instanceof Refused) && !(err instanceof z.ZodError)) {
        throw err;
    }
    const code = err instanceof Refused ? err.code : 'invalid_request';
    console.warn(`[tunnel] ${code}`);
    res.status(code === 'invalid_client' ? 401 : 400).json({
        error: code,
        error_description: err instanceof Refused
            ? err.message
            : 'Something is missing or wrong in the request'
    });
}

export function originsOf({ address }: Share): string[] {
    return [address, ...APPS];
}

export function makeDoor(share: Share): Router {
    const { access, canWrite } = share;
    const router = Router();
    const resource = z.string().refine(asked =>
        asked === `${share.address}/mcp`).optional();
    const scopes = canWrite ? ['read', 'write'] : ['read'];
    const question = z.object({
        response_type: z.literal('code'),
        client_id: z.string(),
        redirect_uri: z.string(),
        code_challenge: z.string().regex(/^[\w-]{43}$/),
        code_challenge_method: z.literal('S256'),
        resource,
        state: z.string().max(4000).optional()
    });
    const exchange = z.discriminatedUnion('grant_type', [
        z.object({
            grant_type: z.literal('authorization_code'),
            code: z.string(),
            client_id: z.string(),
            redirect_uri: z.string(),
            code_verifier: z.string().regex(/^[\w.~-]{43,128}$/),
            resource
        }),
        z.object({
            grant_type: z.literal('refresh_token'),
            refresh_token: z.string(),
            client_id: z.string(),
            resource
        })
    ]);

    router.use((_req, res, next) => {
        res.set('Cache-Control', 'no-store');
        next();
    });

    router.get([RESOURCE_PATH, `${RESOURCE_PATH}/mcp`], (_req, res) => {
        res.json({
            resource: `${share.address}/mcp`,
            authorization_servers: [share.address],
            scopes_supported: scopes,
            bearer_methods_supported: ['header'],
            resource_name: 'pitjob'
        });
    });

    router.get('/.well-known/oauth-authorization-server', (_req, res) => {
        res.json({
            issuer: share.address,
            authorization_endpoint: `${share.address}/authorize`,
            token_endpoint: `${share.address}/token`,
            registration_endpoint: `${share.address}/register`,
            response_types_supported: ['code'],
            grant_types_supported: ['authorization_code', 'refresh_token'],
            token_endpoint_auth_methods_supported: ['none'],
            code_challenge_methods_supported: ['S256'],
            authorization_response_iss_parameter_supported: true,
            scopes_supported: [...scopes, 'offline_access']
        });
    });

    router.post('/register', express.json({ limit: MAX_BODY }), (req, res) => {
        try {
            const asked = registration.parse(req.body);
            const { id, client } = access.register({
                name: asked.client_name, redirects: asked.redirect_uris
            });
            res.status(201).json({
                client_id: id,
                client_id_issued_at: Math.floor(Date.now() / 1000),
                client_name: client.name,
                redirect_uris: client.redirects,
                grant_types: ['authorization_code', 'refresh_token'],
                response_types: ['code'],
                token_endpoint_auth_method: 'none'
            });
        } catch (err) {
            refuse(res, err);
        }
    });

    const form = express.urlencoded({ extended: false, limit: MAX_BODY });

    router.all('/authorize', form, (req, res) => {
        try {
            const asked = question.parse(req.query);
            const { name, redirects } = access.clientOf(asked.client_id);
            const redirect = asked.redirect_uri;
            if (!redirects.includes(redirect)) {
                throw new Refused('invalid_request', 'Another address');
            }
            const isAnswer = req.method === 'POST';
            if (isAnswer) {
                const { code: given, write } = typed.parse(req.body);
                const code = access.approve(given, {
                    client: asked.client_id, redirect,
                    challenge: asked.code_challenge,
                    write: canWrite && write === 'on'
                });
                if (code) {
                    const back = new URL(redirect);
                    back.searchParams.set('code', code);
                    back.searchParams.set('iss', share.address);
                    if (asked.state !== undefined) {
                        back.searchParams.set('state', asked.state);
                    }
                    res.redirect(303, back.href);
                    return;
                }
            }
            res.status(isAnswer ? 403 : 200).set({
                'Content-Security-Policy': policyFor(redirect),
                'Referrer-Policy': 'same-origin'
            }).type('html').send(askPage({
                name, redirect, canWrite, isWrong: isAnswer
            }));
        } catch (err) {
            refuse(res, err);
        }
    });

    router.post('/token', form, (req, res) => {
        try {
            const asked = exchange.parse(req.body);
            access.clientOf(asked.client_id);
            res.json(asked.grant_type === 'refresh_token'
                ? access.renew(asked.refresh_token, asked.client_id)
                : access.exchange({
                    code: asked.code, client: asked.client_id,
                    redirect: asked.redirect_uri,
                    verifier: asked.code_verifier
                }));
        } catch (err) {
            refuse(res, err);
        }
    });

    router.all('/mcp', (req, res, next) => {
        const [, given] = /^Bearer ([\w-]+)$/i
            .exec(req.get('Authorization') ?? '') ?? [];
        const grant = given ? access.allowed(given) : undefined;
        if (!grant) {
            const why = given ? 'error="invalid_token", ' : '';
            res.set('WWW-Authenticate', `Bearer ${why}resource_metadata="`
                + `${share.address}${RESOURCE_PATH}/mcp", `
                + `scope="${scopes.join(' ')}"`);
            res.status(401).json({ error: 'invalid_token' });
            return;
        }
        res.locals.write = canWrite && grant.write;
        next();
    });

    return router;
}
