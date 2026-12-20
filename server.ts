import dotenv from 'dotenv';
dotenv.config();

import express from 'express';
import path from 'path';
import fs from 'fs';
import os from 'os';
import crypto from 'crypto';
import zlib from 'zlib';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import mammoth from 'mammoth';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

const MAX_DECODED_BYTES = 10 * 1024 * 1024; // 10 MB
const MAX_TEXT_LENGTH = 150_000;

const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
]);

const ALLOWED_TEXT_MIME_TYPES = new Set([
  'text/plain',
  'text/csv',
  'text/markdown',
  'application/json',
]);

const DOCX_MIME_TYPE =
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured on the server. Add it in Settings > Secrets.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function sanitizeNumber(value: unknown, fallback = 0, min = 0, max = 1e12): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}

function sanitizeString(value: unknown, fallback = '', maxLen = 2000): string {
  if (typeof value !== 'string') return fallback;
  return value.trim().slice(0, maxLen);
}

function sanitizeBillingCycle(value: unknown): 'one-time' | 'monthly' | 'quarterly' | 'annual' {
  const normalized = typeof value === 'string' ? value.toLowerCase().trim() : '';
  if (normalized === 'monthly' || normalized === 'month' || normalized === 'mo') return 'monthly';
  if (normalized === 'quarterly' || normalized === 'quarter') return 'quarterly';
  if (normalized === 'annual' || normalized === 'annually' || normalized === 'yearly' || normalized === 'year') {
    return 'annual';
  }
  return 'one-time';
}

function resolveMimeType(fileName: string, providedMime: string): string {
  const mime = (providedMime || '').toLowerCase().trim();
  if (
    mime === 'application/pdf' ||
    mime === DOCX_MIME_TYPE ||
    ALLOWED_IMAGE_MIME_TYPES.has(mime) ||
    ALLOWED_TEXT_MIME_TYPES.has(mime)
  ) {
    return mime;
  }

  const ext = path.extname(fileName).toLowerCase();
  if (ext === '.pdf') return 'application/pdf';
  if (ext === '.docx') return DOCX_MIME_TYPE;
  if (ext === '.png') return 'image/png';
  if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg';
  if (ext === '.webp') return 'image/webp';
  if (ext === '.gif') return 'image/gif';
  if (ext === '.csv') return 'text/csv';
  if (ext === '.md') return 'text/markdown';
  if (ext === '.json') return 'application/json';
  if (ext === '.txt') return 'text/plain';

  return mime;
}

const PACKAGE_EXTRACTION_SCHEMA = {
  type: 'object',
  properties: {
    packages: {
      type: 'array',
      description: 'List of service or product packages extracted from the document.',
      items: {
        type: 'object',
        properties: {
          name: {
            type: 'string',
            description: 'Clear package title (e.g., Starter Website Package, Cloud DevOps Retainer).',
          },
          category: {
            type: 'string',
            description: 'Short category such as Web Development, Mobile App, Cloud & DevOps, AI & Automation, SaaS, Consulting, or Maintenance.',
          },
          description: {
            type: 'string',
            description: 'Concise 1-2 sentence overview summarizing what this package includes.',
          },
          billingCycle: {
            type: 'string',
            description: 'One of: one-time, monthly, quarterly, annual.',
          },
          isGstApplicable: {
            type: 'boolean',
            description: 'True if GST/tax applies or is mentioned, false if explicitly tax-exempt or non-GST.',
          },
          items: {
            type: 'array',
            description: 'Line items / deliverables / pricing components inside this package.',
            items: {
              type: 'object',
              properties: {
                description: {
                  type: 'string',
                  description: 'Specific deliverable or line item name.',
                },
                hsnSac: {
                  type: 'string',
                  description: 'HSN or SAC code if listed, otherwise default IT services code (e.g., 998314 for software dev, 998313 for IT consulting, 998315 for cloud/hosting, 998316 for maintenance).',
                },
                quantity: {
                  type: 'number',
                  description: 'Quantity of the line item. Defaults to 1 if unspecified.',
                },
                unit: {
                  type: 'string',
                  description: 'Unit such as project, mo, hrs, sprint, units, license, or year.',
                },
                unitPrice: {
                  type: 'number',
                  description: 'Numeric unit price in INR (excluding tax if broken out, or the stated price). Use 0 if price is not specified.',
                },
                discountPercent: {
                  type: 'number',
                  description: 'Discount percentage between 0 and 100. Default 0.',
                },
                taxRate: {
                  type: 'number',
                  description: 'GST percentage (commonly 0, 5, 12, 18, or 28). Default 18 if GST applies.',
                },
              },
              required: ['description', 'hsnSac', 'quantity', 'unit', 'unitPrice', 'discountPercent', 'taxRate'],
            },
          },
          notes: {
            type: 'string',
            description: 'Any timeline, deliverables notes, exclusions, or validity info mentioned.',
          },
          termsAndConditions: {
            type: 'string',
            description: 'Any payment milestones or terms mentioned for this package.',
          },
        },
        required: ['name', 'category', 'description', 'billingCycle', 'isGstApplicable', 'items'],
      },
    },
  },
  required: ['packages'],
};

const SYSTEM_INSTRUCTION = `You are a structured data extraction engine for an Indian IT products and services billing software (Xyperis Billing Software).
Your job is to accurately extract commercial service/product packages, pricing tiers, deliverables, HSN/SAC codes, GST tax rates, billing cycles, notes, and payment terms from uploaded company documents (brochures, rate cards, proposals, PDFs, Word docs, spreadsheets, text notes, or images).

Rules:
1. If the document defines multiple packages or pricing tiers (e.g., Basic / Standard / Premium / Enterprise), extract EACH package as a separate entry in the "packages" array.
2. If the document describes a single bundled project/service package with a list of deliverables and one total price (no per-item prices), create a single package with the main priced line item (or clean breakdown where the sum matches the stated price). Do NOT double-count prices.
3. Strip currency symbols (₹, Rs., INR, $) and commas so unitPrice is a pure number. If amounts are in USD/other currency and no INR rate is given, keep the numeric value and mention the original currency in notes.
4. Default HSN/SAC codes only when missing: 998314 (software design/dev), 998313 (IT consulting), 998315 (cloud/hosting/DevOps), 998316 (IT maintenance/AMC), 998319 (AI/other IT services).
5. Default taxRate to 18 for GST-applicable Indian IT services unless the document explicitly specifies another GST rate or says Non-GST / tax-exempt.
6. Keep descriptions clean, concise, and ready to drop directly onto a client quotation or tax invoice.
7. Never invent packages that are not supported by the uploaded document.`;

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '15mb' }));

  // =========================================================================
  // Server-Side Authentication & Role-Based Authorization (RBAC)
  // =========================================================================
  type UserRole = 'super_admin' | 'finance_manager' | 'sales_executive';

  interface StoredUser {
    id: string;
    name: string;
    email: string;
    role: UserRole;
    department: string;
    passwordHash: string; // format: scrypt:<saltHex>:<hashHex>
    createdAt: string;
  }

  interface PublicUser {
    id: string;
    name: string;
    email: string;
    role: UserRole;
    department: string;
  }

  interface TokenPayload {
    sub: string;
    jti: string;
    email: string;
    name: string;
    role: UserRole;
    department: string;
    iat: number;
    exp: number;
  }

  const AUTH_TOKEN_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours
  const AUTH_SECRET =
    process.env.AUTH_SECRET?.trim() || crypto.randomBytes(32).toString('hex');
  const PRIMARY_DATA_DIR = process.env.AUTH_DATA_DIR
    ? path.resolve(process.env.AUTH_DATA_DIR)
    : path.resolve(__dirname, '.data');
  const FALLBACK_DATA_DIR = path.join(os.tmpdir(), 'xyperis-billing-data');
  let activeDataDir = PRIMARY_DATA_DIR;

  function getUsersFilePath(dir = activeDataDir): string {
    return path.join(dir, 'auth-users.json');
  }

  function ensureWritableDataDir(dir: string): boolean {
    try {
      fs.mkdirSync(dir, { recursive: true });
      fs.accessSync(dir, fs.constants.W_OK);
      return true;
    } catch {
      return false;
    }
  }

  if (!ensureWritableDataDir(PRIMARY_DATA_DIR)) {
    if (ensureWritableDataDir(FALLBACK_DATA_DIR)) {
      activeDataDir = FALLBACK_DATA_DIR;
      console.warn(
        `Auth data dir "${PRIMARY_DATA_DIR}" is not writable; using fallback "${FALLBACK_DATA_DIR}".`
      );
    } else {
      console.error(
        `Neither "${PRIMARY_DATA_DIR}" nor "${FALLBACK_DATA_DIR}" is writable for auth storage.`
      );
    }
  }

  // Ensure token revocation list stays bounded in memory
  const revokedTokenIds = new Map<string, number>();

  function pruneRevokedTokens() {
    const now = Date.now();
    for (const [jti, exp] of revokedTokenIds.entries()) {
      if (exp <= now) revokedTokenIds.delete(jti);
    }
  }

  // Sliding-window IP rate limiter for login/bootstrap
  const authAttempts = new Map<string, number[]>();
  function isRateLimited(ip: string, maxAttempts = 12, windowMs = 5 * 60 * 1000): boolean {
    const now = Date.now();
    const recent = (authAttempts.get(ip) || []).filter((ts) => now - ts < windowMs);
    if (recent.length >= maxAttempts) {
      authAttempts.set(ip, recent);
      return true;
    }
    recent.push(now);
    authAttempts.set(ip, recent);
    return false;
  }

  function hashPassword(password: string): string {
    const salt = crypto.randomBytes(16).toString('hex');
    const derived = crypto.scryptSync(password, salt, 64).toString('hex');
    return `scrypt:${salt}:${derived}`;
  }

  function verifyPassword(password: string, storedHash: string): boolean {
    const parts = storedHash.split(':');
    if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
    const [, salt, hashHex] = parts;
    const expected = Buffer.from(hashHex, 'hex');
    const actual = crypto.scryptSync(password, salt, expected.length);
    if (actual.length !== expected.length) return false;
    return crypto.timingSafeEqual(actual, expected);
  }

  function timingSafeStringEqual(a: string, b: string): boolean {
    const hashA = crypto.createHash('sha256').update(a).digest();
    const hashB = crypto.createHash('sha256').update(b).digest();
    return crypto.timingSafeEqual(hashA, hashB);
  }

  function isValidEmail(email: string): boolean {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 200;
  }

  function sanitizeRole(value: unknown): UserRole | null {
    if (value === 'super_admin' || value === 'finance_manager' || value === 'sales_executive') {
      return value;
    }
    return null;
  }

  function defaultDepartmentForRole(role: UserRole): string {
    if (role === 'super_admin') return 'Executive / Admin';
    if (role === 'finance_manager') return 'Finance & GST Compliance';
    return 'Client Partnerships & Sales';
  }

  function readUsersStore(): StoredUser[] {
    const candidates =
      activeDataDir === FALLBACK_DATA_DIR
        ? [getUsersFilePath(FALLBACK_DATA_DIR), getUsersFilePath(PRIMARY_DATA_DIR)]
        : [getUsersFilePath(PRIMARY_DATA_DIR), getUsersFilePath(FALLBACK_DATA_DIR)];

    for (const filePath of candidates) {
      try {
        if (!fs.existsSync(filePath)) continue;
        const raw = fs.readFileSync(filePath, 'utf8');
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed as StoredUser[];
      } catch (err) {
        console.error(`Failed to read auth user store at ${filePath}:`, err);
      }
    }
    return [];
  }

  function writeUsersToDir(dir: string, users: StoredUser[]): void {
    fs.mkdirSync(dir, { recursive: true });
    const targetFile = getUsersFilePath(dir);
    const tmpPath = `${targetFile}.tmp.${process.pid}.${Date.now()}`;
    fs.writeFileSync(tmpPath, JSON.stringify(users, null, 2), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmpPath, targetFile);
  }

  function writeUsersStore(users: StoredUser[]): void {
    try {
      writeUsersToDir(activeDataDir, users);
    } catch (primaryErr) {
      if (activeDataDir !== FALLBACK_DATA_DIR) {
        console.warn(
          `Primary auth store write failed at "${activeDataDir}"; switching to "${FALLBACK_DATA_DIR}".`,
          primaryErr
        );
        writeUsersToDir(FALLBACK_DATA_DIR, users);
        activeDataDir = FALLBACK_DATA_DIR;
      } else {
        throw primaryErr;
      }
    }
  }

  function toPublicUser(u: StoredUser): PublicUser {
    return {
      id: u.id,
      name: u.name,
      email: u.email,
      role: u.role,
      department: u.department,
    };
  }

  const PRIMARY_ADMIN_EMAIL = (process.env.ADMIN_EMAIL || 'xyperistech@gmail.com')
    .trim()
    .toLowerCase();

  function getEnvAdminConfig(): { email: string; password: string } | null {
    const password = process.env.ADMIN_PASSWORD || '';
    if (!password) return null;
    return { email: PRIMARY_ADMIN_EMAIL, password };
  }

  function signToken(user: PublicUser): string {
    const now = Date.now();
    const payload: TokenPayload = {
      sub: user.id,
      jti: crypto.randomUUID(),
      email: user.email,
      name: user.name,
      role: user.role,
      department: user.department,
      iat: now,
      exp: now + AUTH_TOKEN_TTL_MS,
    };
    const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
    const signature = crypto
      .createHmac('sha256', AUTH_SECRET)
      .update(encodedPayload)
      .digest('base64url');
    return `${encodedPayload}.${signature}`;
  }

  function verifyToken(token: string): TokenPayload | null {
    pruneRevokedTokens();
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [encodedPayload, signature] = parts;
    if (!encodedPayload || !signature) return null;

    const expectedSig = crypto
      .createHmac('sha256', AUTH_SECRET)
      .update(encodedPayload)
      .digest('base64url');
    const sigBuf = Buffer.from(signature, 'utf8');
    const expBuf = Buffer.from(expectedSig, 'utf8');
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return null;
    }

    try {
      const payload = JSON.parse(
        Buffer.from(encodedPayload, 'base64url').toString('utf8')
      ) as TokenPayload;
      if (!payload || typeof payload.exp !== 'number' || payload.exp <= Date.now()) {
        return null;
      }
      if (revokedTokenIds.has(payload.jti)) {
        return null;
      }
      return payload;
    } catch {
      return null;
    }
  }

  function extractBearerToken(req: express.Request): string | null {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
    const token = authHeader.slice('Bearer '.length).trim();
    return token || null;
  }

  type AuthedRequest = express.Request & { authUser?: PublicUser; authToken?: TokenPayload };

  let cachedFirebaseApiKey: string | null = null;
  function getFirebaseApiKey(): string | null {
    if (cachedFirebaseApiKey !== null) return cachedFirebaseApiKey || null;
    try {
      const cfgPath = path.resolve(__dirname, 'firebase-applet-config.json');
      if (!fs.existsSync(cfgPath)) {
        cachedFirebaseApiKey = '';
        return null;
      }
      const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as { apiKey?: string };
      cachedFirebaseApiKey = typeof cfg.apiKey === 'string' ? cfg.apiKey.trim() : '';
      return cachedFirebaseApiKey || null;
    } catch {
      cachedFirebaseApiKey = '';
      return null;
    }
  }

  async function verifyFirebaseIdToken(idToken: string): Promise<PublicUser | null> {
    const apiKey = getFirebaseApiKey();
    if (!apiKey) return null;
    try {
      const resp = await fetch(
        `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ idToken }),
        }
      );
      if (!resp.ok) return null;
      const data = (await resp.json()) as {
        users?: Array<{
          localId?: string;
          email?: string;
          emailVerified?: boolean;
          displayName?: string;
        }>;
      };
      const fbUser = data.users?.[0];
      if (!fbUser || !fbUser.localId) return null;
      const email = (fbUser.email || '').trim().toLowerCase();
      const isPrimary = Boolean(fbUser.emailVerified) && email === PRIMARY_ADMIN_EMAIL;
      return {
        id: fbUser.localId,
        name: fbUser.displayName || email.split('@')[0] || 'Workspace User',
        email,
        role: isPrimary ? 'super_admin' : 'sales_executive',
        department: isPrimary ? 'Executive / Founder' : 'Client Partnerships & Sales',
      };
    } catch {
      return null;
    }
  }

  async function requireAuth(
    req: AuthedRequest,
    res: express.Response,
    next: express.NextFunction
  ) {
    const token = extractBearerToken(req);
    if (!token) {
      return res.status(401).json({ error: 'Authentication required. Please sign in.' });
    }
    const payload = verifyToken(token);
    if (payload) {
      req.authUser = {
        id: payload.sub,
        name: payload.name,
        email: payload.email,
        role: payload.role,
        department: payload.department,
      };
      req.authToken = payload;
      return next();
    }
    const fbUser = await verifyFirebaseIdToken(token);
    if (fbUser) {
      req.authUser = fbUser;
      return next();
    }
    return res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
  }

  function requireRole(...allowedRoles: UserRole[]) {
    return (req: AuthedRequest, res: express.Response, next: express.NextFunction) => {
      if (!req.authUser) {
        return res.status(401).json({ error: 'Authentication required.' });
      }
      if (!allowedRoles.includes(req.authUser.role)) {
        return res.status(403).json({ error: 'You do not have permission to perform this action.' });
      }
      return next();
    };
  }

  // Auth status (used by login screen to decide between first-run setup vs sign-in)
  app.get('/api/auth/status', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const envAdmin = getEnvAdminConfig();
    const users = readUsersStore();
    const hasAdminAccount = Boolean(envAdmin) || users.some((u) => u.role === 'super_admin');
    return res.json({
      hasUsers: users.length > 0,
      envAdminConfigured: Boolean(envAdmin),
      requiresSetup: !hasAdminAccount,
      adminEmailHint: '',
    });
  });

  // One-time first-run admin bootstrap (locks automatically once a super_admin exists or ADMIN_PASSWORD is set)
  app.post('/api/auth/bootstrap', (req, res) => {
    try {
      const ip = req.ip || 'unknown';
      if (isRateLimited(ip, 10)) {
        return res.status(429).json({ error: 'Too many attempts. Please wait a few minutes.' });
      }

      const envAdmin = getEnvAdminConfig();
      const existingUsers = readUsersStore();
      const hasAdminAccount =
        Boolean(envAdmin) || existingUsers.some((u) => u.role === 'super_admin');
      if (hasAdminAccount) {
        return res.status(409).json({
          error: 'Admin setup has already been completed. Please sign in with your credentials.',
        });
      }

      const name = sanitizeString(req.body?.name, '', 120);
      const email = sanitizeString(req.body?.email, '', 200).toLowerCase();
      const password = typeof req.body?.password === 'string' ? req.body.password : '';

      if (!name || name.length < 2) {
        return res.status(400).json({ error: 'Please enter the administrator full name.' });
      }
      if (!isValidEmail(email)) {
        return res.status(400).json({ error: 'Please enter a valid email address.' });
      }
      if (!timingSafeStringEqual(email, PRIMARY_ADMIN_EMAIL)) {
        return res.status(403).json({
          error: 'Only the authorized primary Super Admin email can complete initial setup.',
        });
      }
      if (password.length < 8) {
        return res.status(400).json({ error: 'Password must be at least 8 characters long.' });
      }
      if (password.length > 200) {
        return res.status(400).json({ error: 'Password must be 200 characters or fewer.' });
      }

      const newAdmin: StoredUser = {
        id: `usr_${crypto.randomUUID()}`,
        name,
        email,
        role: 'super_admin',
        department: 'Executive / Founder',
        passwordHash: hashPassword(password),
        createdAt: new Date().toISOString(),
      };

      const filteredUsers = existingUsers.filter((u) => u.email.toLowerCase() !== email);
      writeUsersStore([...filteredUsers, newAdmin]);
      const publicUser = toPublicUser(newAdmin);
      const token = signToken(publicUser);
      return res.status(201).json({ token, user: publicUser });
    } catch (err) {
      console.error('Admin bootstrap error:', err);
      return res.status(500).json({
        error: 'Unable to save admin account on the server. Please check server storage permissions.',
      });
    }
  });

  // Real credential verification login
  app.post('/api/auth/login', (req, res) => {
    try {
      const ip = req.ip || 'unknown';
      if (isRateLimited(ip, 15)) {
        return res.status(429).json({ error: 'Too many sign-in attempts. Please wait 5 minutes.' });
      }

      const email = sanitizeString(req.body?.email, '', 200).toLowerCase();
      const password = typeof req.body?.password === 'string' ? req.body.password : '';

      if (!email || !password) {
        return res.status(400).json({ error: 'Email and password are required.' });
      }

      // Environment-configured admin always overrides fallback store hash
      const envAdmin = getEnvAdminConfig();
      if (envAdmin && timingSafeStringEqual(email, envAdmin.email)) {
        if (!timingSafeStringEqual(password, envAdmin.password)) {
          return res.status(401).json({ error: 'Invalid email or password.' });
        }
        const adminUser: PublicUser = {
          id: 'usr_env_admin',
          name: 'Xyperis Administrator',
          email: envAdmin.email,
          role: 'super_admin',
          department: 'Executive / Founder',
        };
        return res.json({ token: signToken(adminUser), user: adminUser });
      }

      const users = readUsersStore();
      const matched = users.find((u) => u.email.toLowerCase() === email);
      if (!matched || !verifyPassword(password, matched.passwordHash)) {
        return res.status(401).json({ error: 'Invalid email or password.' });
      }

      const publicUser = toPublicUser(matched);
      return res.json({ token: signToken(publicUser), user: publicUser });
    } catch (err) {
      console.error('Login error:', err);
      return res.status(500).json({ error: 'Unable to verify credentials right now. Please try again.' });
    }
  });

  // Public self-service account registration (always least-privilege role, rate-limited)
  app.post('/api/auth/signup', (req, res) => {
    try {
      const ip = req.ip || 'unknown';
      if (isRateLimited(`signup:${ip}`, 8, 10 * 60 * 1000)) {
        return res.status(429).json({
          error: 'Too many account creation attempts. Please wait a few minutes and try again.',
        });
      }

      const users = readUsersStore();
      if (users.length >= 200) {
        return res.status(403).json({
          error: 'Maximum workspace account limit reached. Please contact the administrator.',
        });
      }

      const name = sanitizeString(req.body?.name, '', 120);
      const email = sanitizeString(req.body?.email, '', 200).toLowerCase();
      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      const department = sanitizeString(req.body?.department, '', 100);

      if (!name || name.length < 2) {
        return res.status(400).json({ error: 'Please enter your full name (at least 2 characters).' });
      }
      if (!isValidEmail(email)) {
        return res.status(400).json({ error: 'Please enter a valid email address.' });
      }
      if (password.length < 8) {
        return res.status(400).json({ error: 'Password must be at least 8 characters long.' });
      }
      if (password.length > 200) {
        return res.status(400).json({ error: 'Password must be 200 characters or fewer.' });
      }

      if (timingSafeStringEqual(email, PRIMARY_ADMIN_EMAIL)) {
        return res.status(409).json({
          error: 'This email is reserved for the workspace Super Admin. Please use Admin Setup or Sign In.',
        });
      }

      if (users.some((u) => u.email.toLowerCase() === email)) {
        return res.status(409).json({
          error: 'An account with this email already exists. Please sign in instead.',
        });
      }

      // Never trust client-supplied role on public signup; assign least-privilege role
      const assignedRole: UserRole = 'sales_executive';
      const created: StoredUser = {
        id: `usr_${crypto.randomUUID()}`,
        name,
        email,
        role: assignedRole,
        department: department || defaultDepartmentForRole(assignedRole),
        passwordHash: hashPassword(password),
        createdAt: new Date().toISOString(),
      };

      writeUsersStore([...users, created]);
      const publicUser = toPublicUser(created);
      return res.status(201).json({ token: signToken(publicUser), user: publicUser });
    } catch (err) {
      console.error('Signup error:', err);
      return res.status(500).json({
        error: 'Unable to save new account on the server. Please check server storage permissions.',
      });
    }
  });

  // Logout (revoke current token id in memory)
  app.post('/api/auth/logout', (req: AuthedRequest, res) => {
    const token = extractBearerToken(req);
    if (token) {
      const payload = verifyToken(token);
      if (payload) {
        revokedTokenIds.set(payload.jti, payload.exp);
      }
    }
    return res.json({ ok: true });
  });

  // Current authenticated user
  app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
    return res.json({ user: req.authUser });
  });

  // Authenticated password change for stored users
  app.post('/api/auth/change-password', requireAuth, (req: AuthedRequest, res) => {
    if (!req.authUser) return res.status(401).json({ error: 'Unauthorized.' });
    if (req.authUser.id === 'usr_env_admin') {
      return res.status(400).json({
        error: 'This admin password is managed via environment secrets (ADMIN_PASSWORD).',
      });
    }

    const currentPassword =
      typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

    if (!currentPassword || newPassword.length < 8) {
      return res.status(400).json({
        error: 'Current password is required and new password must be at least 8 characters.',
      });
    }

    const users = readUsersStore();
    const idx = users.findIndex((u) => u.id === req.authUser?.id);
    if (idx === -1) {
      return res.status(404).json({ error: 'User account not found.' });
    }
    if (!verifyPassword(currentPassword, users[idx].passwordHash)) {
      return res.status(401).json({ error: 'Current password is incorrect.' });
    }

    users[idx] = { ...users[idx], passwordHash: hashPassword(newPassword) };
    writeUsersStore(users);
    return res.json({ ok: true });
  });

  // Super Admin: List team accounts
  app.get('/api/auth/users', requireAuth, requireRole('super_admin'), (_req, res) => {
    const envAdmin = getEnvAdminConfig();
    const users = readUsersStore().map(toPublicUser);
    if (envAdmin && !users.some((u) => u.email === envAdmin.email)) {
      users.unshift({
        id: 'usr_env_admin',
        name: 'Xyperis Administrator (Env)',
        email: envAdmin.email,
        role: 'super_admin',
        department: 'Executive / Founder',
      });
    }
    return res.json({ users });
  });

  // Super Admin: Create team member login
  app.post('/api/auth/users', requireAuth, requireRole('super_admin'), (req, res) => {
    const name = sanitizeString(req.body?.name, '', 120);
    const email = sanitizeString(req.body?.email, '', 200).toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const role = sanitizeRole(req.body?.role);
    const department = sanitizeString(
      req.body?.department,
      role ? defaultDepartmentForRole(role) : '',
      100
    );

    if (!name || name.length < 2) {
      return res.status(400).json({ error: 'Full name is required.' });
    }
    if (!isValidEmail(email)) {
      return res.status(400).json({ error: 'Please provide a valid email address.' });
    }
    if (!role) {
      return res.status(400).json({ error: 'Invalid role selected.' });
    }
    if (password.length < 8) {
      return res.status(400).json({ error: 'Password must be at least 8 characters long.' });
    }

    const envAdmin = getEnvAdminConfig();
    if (envAdmin && envAdmin.email === email) {
      return res.status(409).json({ error: 'That email is reserved for the environment admin.' });
    }

    const users = readUsersStore();
    if (users.some((u) => u.email.toLowerCase() === email)) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const created: StoredUser = {
      id: `usr_${crypto.randomUUID()}`,
      name,
      email,
      role,
      department: department || defaultDepartmentForRole(role),
      passwordHash: hashPassword(password),
      createdAt: new Date().toISOString(),
    };

    writeUsersStore([...users, created]);
    return res.status(201).json({ user: toPublicUser(created) });
  });

  // Super Admin: Update team member role
  app.patch('/api/auth/users/:id/role', requireAuth, requireRole('super_admin'), (req: AuthedRequest, res) => {
    const targetId = sanitizeString(req.params?.id, '', 100);
    const nextRole = sanitizeRole(req.body?.role);

    if (!targetId) {
      return res.status(400).json({ error: 'User ID is required.' });
    }
    if (!nextRole) {
      return res.status(400).json({ error: 'Invalid role selected.' });
    }
    if (targetId === 'usr_env_admin') {
      return res.status(400).json({ error: 'Environment admin role cannot be changed here.' });
    }
    if (req.authUser?.id === targetId && nextRole !== 'super_admin') {
      return res.status(400).json({ error: 'You cannot downgrade your own Super Admin role.' });
    }

    const users = readUsersStore();
    const idx = users.findIndex((u) => u.id === targetId);
    if (idx === -1) {
      return res.status(404).json({ error: 'User account not found.' });
    }
    if (users[idx].email.toLowerCase() === PRIMARY_ADMIN_EMAIL && nextRole !== 'super_admin') {
      return res.status(400).json({ error: 'Primary Super Admin role cannot be downgraded.' });
    }

    users[idx] = { ...users[idx], role: nextRole };
    writeUsersStore(users);
    return res.json({ user: toPublicUser(users[idx]) });
  });

  // Super Admin: Delete team member login
  app.delete('/api/auth/users/:id', requireAuth, requireRole('super_admin'), (req: AuthedRequest, res) => {
    const targetId = sanitizeString(req.params?.id, '', 100);
    if (!targetId) {
      return res.status(400).json({ error: 'User ID is required.' });
    }
    if (targetId === 'usr_env_admin') {
      return res.status(400).json({ error: 'Environment admin account cannot be removed here.' });
    }
    if (req.authUser?.id === targetId) {
      return res.status(400).json({ error: 'You cannot delete your own active account.' });
    }

    const users = readUsersStore();
    const targetUser = users.find((u) => u.id === targetId);
    if (!targetUser) {
      return res.status(404).json({ error: 'User account not found.' });
    }
    if (targetUser.email.toLowerCase() === PRIMARY_ADMIN_EMAIL) {
      return res.status(400).json({ error: 'Primary Super Admin account cannot be removed.' });
    }
    const next = users.filter((u) => u.id !== targetId);
    writeUsersStore(next);
    return res.json({ ok: true });
  });

  // Parse uploaded package document (PDF, DOCX, Image, TXT/CSV/MD/JSON) using server-side Gemini API
  app.post(
    '/api/packages/parse-document',
    requireAuth,
    requireRole('super_admin', 'finance_manager', 'sales_executive'),
    async (req, res) => {
    try {
      const body = req.body as {
        fileName?: unknown;
        mimeType?: unknown;
        base64Data?: unknown;
        textContent?: unknown;
      };

      const rawFileName = sanitizeString(body?.fileName, 'document', 200);
      const safeFileName = path.basename(rawFileName);
      const resolvedMime = resolveMimeType(safeFileName, sanitizeString(body?.mimeType, '', 150));

      const base64Data = typeof body?.base64Data === 'string' ? body.base64Data.trim() : '';
      const textContent = typeof body?.textContent === 'string' ? body.textContent.trim() : '';

      if (!base64Data && !textContent) {
        return res.status(400).json({ error: 'No document content was provided.' });
      }

      if (textContent && textContent.length > MAX_TEXT_LENGTH) {
        return res.status(400).json({ error: 'Text document is too large (max 150,000 characters).' });
      }

      const inputBlocks: Array<
        | { type: 'text'; text: string }
        | { type: 'image'; mime_type: string; data: string }
        | { type: 'document'; mime_type: string; data: string }
      > = [];

      const extractionPrompt = `Extract all service/product package details from this uploaded company document ("${safeFileName}"). Return structured JSON matching the schema with accurate line items, quantities, unit prices, HSN/SAC codes, GST rates, billing cycle, notes, and terms.`;

      if (textContent && (!base64Data || ALLOWED_TEXT_MIME_TYPES.has(resolvedMime))) {
        inputBlocks.push({
          type: 'text',
          text: `${extractionPrompt}\n\n--- DOCUMENT CONTENT ---\n${textContent}`,
        });
      } else if (base64Data) {
        // Strip data URL prefix if client accidentally sent one
        const cleanBase64 = base64Data.includes(',')
          ? base64Data.slice(base64Data.indexOf(',') + 1)
          : base64Data;

        const buffer = Buffer.from(cleanBase64, 'base64');
        if (buffer.length === 0) {
          return res.status(400).json({ error: 'Uploaded file appears to be empty or corrupted.' });
        }
        if (buffer.length > MAX_DECODED_BYTES) {
          return res.status(413).json({ error: 'File exceeds the 10 MB upload limit.' });
        }

        if (resolvedMime === 'application/pdf') {
          inputBlocks.push({
            type: 'document',
            mime_type: 'application/pdf',
            data: cleanBase64,
          });
          inputBlocks.push({
            type: 'text',
            text: extractionPrompt,
          });
        } else if (ALLOWED_IMAGE_MIME_TYPES.has(resolvedMime)) {
          inputBlocks.push({
            type: 'image',
            mime_type: resolvedMime,
            data: cleanBase64,
          });
          inputBlocks.push({
            type: 'text',
            text: extractionPrompt,
          });
        } else if (resolvedMime === DOCX_MIME_TYPE) {
          const docxResult = await mammoth.extractRawText({ buffer });
          const extractedText = (docxResult.value || '').trim().slice(0, MAX_TEXT_LENGTH);
          if (!extractedText) {
            return res.status(400).json({
              error: 'No readable text was found inside the uploaded DOCX file.',
            });
          }
          inputBlocks.push({
            type: 'text',
            text: `${extractionPrompt}\n\n--- EXTRACTED DOCX CONTENT ---\n${extractedText}`,
          });
        } else if (ALLOWED_TEXT_MIME_TYPES.has(resolvedMime)) {
          const decodedText = buffer.toString('utf8').trim().slice(0, MAX_TEXT_LENGTH);
          if (!decodedText) {
            return res.status(400).json({ error: 'Uploaded text file is empty.' });
          }
          inputBlocks.push({
            type: 'text',
            text: `${extractionPrompt}\n\n--- DOCUMENT CONTENT ---\n${decodedText}`,
          });
        } else {
          return res.status(400).json({
            error: `Unsupported file type (${resolvedMime || path.extname(safeFileName) || 'unknown'}). Upload a PDF, DOCX, PNG/JPG/WEBP image, TXT, CSV, MD, or JSON file.`,
          });
        }
      }

      const ai = getGeminiClient();

      // Call Gemini Interactions API with a brief retry on transient 5xx/network errors
      let interaction: Awaited<ReturnType<typeof ai.interactions.create>> | null = null;
      let lastError: unknown = null;

      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          interaction = await ai.interactions.create({
            model: 'gemini-helium',
            system_instruction: SYSTEM_INSTRUCTION,
            input: inputBlocks,
            store: false,
            response_format: {
              type: 'text',
              mime_type: 'application/json',
              schema: PACKAGE_EXTRACTION_SCHEMA,
            },
          });
          break;
        } catch (err) {
          lastError = err;
          if (attempt === 0) {
            await new Promise((resolve) => setTimeout(resolve, 600));
          }
        }
      }

      if (!interaction) {
        throw lastError || new Error('Failed to parse document.');
      }

      const rawJson = interaction.output_text?.trim();
      if (!rawJson) {
        return res.status(502).json({
          error: 'The document parser returned an empty response. Please try another document or clearer scan.',
        });
      }

      let parsed: { packages?: unknown[] };
      try {
        parsed = JSON.parse(rawJson) as { packages?: unknown[] };
      } catch {
        return res.status(502).json({
          error: 'Failed to decode structured package data from the document.',
        });
      }

      const rawPackages = Array.isArray(parsed?.packages) ? parsed.packages : [];
      if (rawPackages.length === 0) {
        return res.status(422).json({
          error: 'No package or pricing details could be found in this document.',
        });
      }

      const normalizedPackages = rawPackages.slice(0, 25).map((rawPkg, pkgIdx) => {
        const pkg = (rawPkg && typeof rawPkg === 'object' ? rawPkg : {}) as Record<string, unknown>;
        const isGstApplicable = typeof pkg.isGstApplicable === 'boolean' ? pkg.isGstApplicable : true;
        const rawItems = Array.isArray(pkg.items) ? pkg.items : [];

        const items = rawItems.slice(0, 50).map((rawItem, itemIdx) => {
          const item = (rawItem && typeof rawItem === 'object' ? rawItem : {}) as Record<string, unknown>;
          return {
            id: `pitem_${Date.now()}_${pkgIdx}_${itemIdx}`,
            description: sanitizeString(item.description, 'Service Deliverable', 500),
            hsnSac: sanitizeString(item.hsnSac, '998314', 20) || '998314',
            quantity: sanitizeNumber(item.quantity, 1, 0.01, 1_000_000),
            unit: sanitizeString(item.unit, 'project', 30) || 'project',
            unitPrice: sanitizeNumber(item.unitPrice, 0, 0, 1e10),
            discountPercent: sanitizeNumber(item.discountPercent, 0, 0, 100),
            taxRate: isGstApplicable ? sanitizeNumber(item.taxRate, 18, 0, 28) : 0,
          };
        });

        const finalItems =
          items.length > 0
            ? items
            : [
                {
                  id: `pitem_${Date.now()}_${pkgIdx}_0`,
                  description: sanitizeString(pkg.name, 'Service Package', 500),
                  hsnSac: '998314',
                  quantity: 1,
                  unit: 'project',
                  unitPrice: 0,
                  discountPercent: 0,
                  taxRate: isGstApplicable ? 18 : 0,
                },
              ];

        const subtotal = finalItems.reduce((sum, it) => {
          const gross = it.quantity * it.unitPrice;
          const disc = (gross * it.discountPercent) / 100;
          return sum + (gross - disc);
        }, 0);

        const totalTax = isGstApplicable
          ? finalItems.reduce((sum, it) => {
              const gross = it.quantity * it.unitPrice;
              const taxable = gross - (gross * it.discountPercent) / 100;
              return sum + (taxable * it.taxRate) / 100;
            }, 0)
          : 0;

        return {
          name: sanitizeString(pkg.name, `Package ${pkgIdx + 1}`, 200),
          category: sanitizeString(pkg.category, 'IT Services', 100) || 'IT Services',
          description: sanitizeString(pkg.description, '', 1000),
          billingCycle: sanitizeBillingCycle(pkg.billingCycle),
          isGstApplicable,
          items: finalItems,
          subtotal: Math.round(subtotal * 100) / 100,
          totalTax: Math.round(totalTax * 100) / 100,
          grandTotal: Math.round((subtotal + totalTax) * 100) / 100,
          notes: sanitizeString(pkg.notes, '', 1500),
          termsAndConditions: sanitizeString(pkg.termsAndConditions, '', 2000),
          sourceFileName: safeFileName,
        };
      });

      return res.json({
        sourceFileName: safeFileName,
        packages: normalizedPackages,
      });
    } catch (err) {
      console.error('Package document parsing error:', err);
      const message = err instanceof Error ? err.message : 'Unexpected server error while parsing document.';
      const status = message.includes('GEMINI_API_KEY')
        ? 503
        : message.includes('PERMISSION_DENIED') || message.includes('API_KEY_INVALID')
        ? 403
        : message.includes('RESOURCE_EXHAUSTED') || message.includes('429')
        ? 429
        : 500;
      return res.status(status).json({ error: message });
    }
  });

  // Ensure unmatched /api/* routes and errors always return JSON instead of HTML pages
  app.all('/api/*', (_req, res) => {
    return res.status(404).json({ error: 'API endpoint not found.' });
  });

  app.use(
    (
      err: unknown,
      req: express.Request,
      res: express.Response,
      next: express.NextFunction
    ) => {
      if (!req.path.startsWith('/api/')) return next(err);
      console.error('Unhandled API error:', err);
      return res.status(500).json({ error: 'Unexpected server error while processing your request.' });
    }
  );

  // Frontend serving
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      const COMPRESSIBLE_EXTS = new Set(['.js', '.mjs', '.css', '.html', '.svg', '.json', '.txt']);
      const MIME_MAP: Record<string, string> = {
        '.js': 'application/javascript; charset=utf-8',
        '.mjs': 'application/javascript; charset=utf-8',
        '.css': 'text/css; charset=utf-8',
        '.html': 'text/html; charset=utf-8',
        '.svg': 'image/svg+xml',
        '.json': 'application/json; charset=utf-8',
        '.txt': 'text/plain; charset=utf-8',
      };
      const gzipCache = new Map<string, Buffer>();

      // Serve pre-gzipped static text/JS/CSS assets with aggressive caching for hashed bundles
      app.use((req, res, next) => {
        if (req.method !== 'GET' && req.method !== 'HEAD') return next();
        const reqPath = req.path === '/' ? '/index.html' : req.path;
        const ext = path.extname(reqPath).toLowerCase();
        if (!COMPRESSIBLE_EXTS.has(ext)) return next();

        const acceptsGzip = /\bgzip\b/.test(req.headers['accept-encoding'] || '');
        if (!acceptsGzip) return next();

        const resolved = path.resolve(distDir, `.${reqPath}`);
        if (!resolved.startsWith(distDir + path.sep) || !fs.existsSync(resolved) || fs.statSync(resolved).isDirectory()) {
          return next();
        }

        let gzBuf = gzipCache.get(resolved);
        if (!gzBuf) {
          gzBuf = zlib.gzipSync(fs.readFileSync(resolved), { level: 6 });
          gzipCache.set(resolved, gzBuf);
        }

        res.setHeader('Content-Type', MIME_MAP[ext] || 'application/octet-stream');
        res.setHeader('Content-Encoding', 'gzip');
        res.setHeader('Vary', 'Accept-Encoding');
        if (reqPath.startsWith('/assets/')) {
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        } else {
          res.setHeader('Cache-Control', 'no-cache');
        }
        res.setHeader('Content-Length', String(gzBuf.length));
        if (req.method === 'HEAD') return res.status(200).end();
        return res.status(200).end(gzBuf);
      });

      app.use(
        '/assets',
        express.static(path.join(distDir, 'assets'), {
          maxAge: '1y',
          immutable: true,
        })
      );
      app.use(express.static(distDir, { maxAge: '1h' }));
      app.get('*', (_req, res) => {
        res.setHeader('Cache-Control', 'no-cache');
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Xyperis Billing Software server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
