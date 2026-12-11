import dotenv from 'dotenv';
import path from 'node:path';
import Fastify, { FastifyRequest } from 'fastify';
import cors from '@fastify/cors';
import rateLimit from '@fastify/rate-limit';
import { Bot } from 'grammy';
import { db } from './db';
import { registerApiRoutes } from './api';
import { isPlaceholderSecret, resolveWebAppUrl } from './config';

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const PRIVATE_OR_LOOPBACK_IP_RE = /^(?:127\.|10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[0-1])\.|::1$|::ffff:127\.|::ffff:10\.|::ffff:192\.168\.|::ffff:172\.(?:1[6-9]|2\d|3[0-1])\.|fc|fd)/i;

export function resolveClientIp(request: FastifyRequest): string {
    const socketAddr = request.socket?.remoteAddress || '';
    if (PRIVATE_OR_LOOPBACK_IP_RE.test(socketAddr)) {
        const realIp = request.headers['x-real-ip'];
        if (typeof realIp === 'string' && realIp.trim().length > 0 && realIp.length <= 64) {
            return realIp.trim();
        }
    }
    return request.ip;
}

export async function createApiServer() {
    const token = process.env.TELEGRAM_BOT_TOKEN?.trim() ?? '';
    if (isPlaceholderSecret(token)) throw new Error('TELEGRAM_BOT_TOKEN is required for the API');
    const webAppUrl = resolveWebAppUrl(process.env.WEBAPP_URL);
    const allowedOrigins = new Set([
        new URL(webAppUrl).origin,
        ...(process.env.CORS_EXTRA_ORIGINS ?? '')
            .split(',')
            .map((o) => o.trim())
            .filter(Boolean)
            .map((o) => new URL(o).origin),
    ]);

    const fastify = Fastify({
        logger: true,
        trustProxy: ['127.0.0.1', '::1', '10.0.0.0/8', '172.16.0.0/12', '192.168.0.0/16'],
    });

    await fastify.register(cors, {
        origin: (origin, callback) => {
            if (!origin || process.env.NODE_ENV === 'development') return callback(null, true);
            callback(null, allowedOrigins.has(origin));
        },
        methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
        allowedHeaders: ['Content-Type', 'Authorization', 'x-telegram-init-data', 'x-dev-user-id', 'x-admin-token'],
    });

    await fastify.register(rateLimit, {
        max: 100,
        timeWindow: '1 minute',
        keyGenerator: resolveClientIp,
    });

    fastify.addHook('onSend', async (_request, reply, payload) => {
        reply.header('X-Content-Type-Options', 'nosniff');
        return payload;
    });

    registerApiRoutes(fastify, new Bot(token));
    fastify.get('/api/health', async () => ({ status: 'ok' }));
    fastify.get('/api/ready', async (_request, reply) => {
        try {
            await db.query('SELECT 1 FROM schema_migrations LIMIT 1');
            return { status: 'ready' };
        } catch {
            return reply.code(503).send({ status: 'not_ready' });
        }
    });

    return fastify;
}

export async function startApiServer() {
    const fastify = await createApiServer();
    const port = Number(process.env.PORT) || 3000;
    await fastify.listen({ port, host: '0.0.0.0' });

    const shutdown = async (signal: string) => {
        fastify.log.info({ signal }, 'Shutting down API server');
        await fastify.close().catch(() => undefined);
        await db.end().catch(() => undefined);
        process.exit(0);
    };

    process.once('SIGINT', () => void shutdown('SIGINT'));
    process.once('SIGTERM', () => void shutdown('SIGTERM'));
}

if (require.main === module) {
    startApiServer().catch((error) => {
        console.error(error);
        process.exit(1);
    });
}
