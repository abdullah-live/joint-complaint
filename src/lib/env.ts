import 'server-only';
import { z } from 'zod';

const schema = z.object({
  APP_URL: z.url().transform((v) => new URL(v).origin),
  MONGODB_URI: z.string().regex(/^mongodb(\+srv)?:\/\//),
  MONGODB_DB: z.string().min(1).default('joint_complaint'),
  ADMIN_PASSWORD_HASH: z.string().regex(/^scrypt:\d+:\d+:\d+:[\w-]+:[\w-]+$/),
  SESSION_SECRET: z.string().min(32),
  RETENTION_DAYS: z.coerce.number().int().min(1).max(3650).default(180),
  MAX_SIGNATURES: z.coerce.number().int().min(1).max(10_000).default(200),
  TIME_ZONE: z.string().default('Europe/Berlin'),
  DATA_PROCESSORS: z.string().default('Vercel Inc. (hosting), MongoDB Inc. (database)'),
  IMPRINT_URL: z.url({ protocol: /^https?$/ }).optional(),
  TRUSTED_IP_HEADER: z.string().optional(),
});

export type Env = z.infer<typeof schema>;
let cached: Env | undefined;

/** Settings are checked once. Only the names of bad settings are reported, never their values. */
export function env(): Env {
  if (cached) return cached;
  const present = Object.fromEntries(Object.entries(process.env).filter(([, v]) => v !== ''));
  const result = schema.safeParse(present);
  if (!result.success) {
    const names = [...new Set(result.error.issues.map((i) => String(i.path[0])))];
    throw new Error(`Missing or invalid settings: ${names.join(', ')}. See .env.example.`);
  }
  return (cached = result.data);
}
