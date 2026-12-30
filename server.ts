import dotenv from 'dotenv';
dotenv.config({ override: true });
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Stripe from 'stripe';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import {
  buildProfileUpdateFromCheckoutSession,
  buildProfileUpdateFromSubscription,
  buildResetProfileUpdate,
  extractSubscriptionPeriodEndIso,
  resolveSafeAppOrigin,
  resolveStripePrice,
} from './src/lib/stripeCatalog.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 3000);

interface StripeConfig {
  secretKey: string;
  issue: string | null;
}

function getStripeConfig(): StripeConfig {
  const secretKey = (process.env.STRIPE_API_SECRET?.trim() || process.env.STRIPE_SECRET_KEY?.trim() || '');
  if (!secretKey) {
    return { secretKey: '', issue: 'manca STRIPE_API_SECRET / STRIPE_SECRET_KEY' };
  }
  if (secretKey.startsWith('sb_')) {
    return {
      secretKey,
      issue:
        'STRIPE_API_SECRET / STRIPE_SECRET_KEY contiene una chiave Supabase (sb_...): sembra scambiata con SUPABASE_ADMIN_KEY / SUPABASE_SERVICE_ROLE_KEY nelle variabili d’ambiente del server',
    };
  }
  return { secretKey, issue: null };
}

function getStripeClient(config: StripeConfig = getStripeConfig()): Stripe | null {
  if (config.issue || !config.secretKey) return null;
  return new Stripe(config.secretKey);
}

interface SupabaseAdminConfig {
  url: string;
  serviceRoleKey: string;
  missingVars: string[];
  invalidReason: string | null;
}

function getSupabaseAdminConfig(): SupabaseAdminConfig {
  const url = (process.env.SUPABASE_URL?.trim() || process.env.VITE_SUPABASE_URL?.trim() || '');
  const serviceRoleKey = (
    process.env.SUPABASE_ADMIN_KEY?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    ''
  );
  const missingVars: string[] = [];
  let invalidReason: string | null = null;

  if (!url) missingVars.push('SUPABASE_URL / VITE_SUPABASE_URL');
  if (!serviceRoleKey) {
    missingVars.push('SUPABASE_ADMIN_KEY / SUPABASE_SERVICE_ROLE_KEY');
  } else if (/^(sk|pk|rk)_(test|live)_/.test(serviceRoleKey)) {
    invalidReason =
      'SUPABASE_ADMIN_KEY / SUPABASE_SERVICE_ROLE_KEY contiene una chiave Stripe (sk_/pk_/rk_...): sembra scambiata con STRIPE_API_SECRET / STRIPE_SECRET_KEY nelle variabili d’ambiente del server';
  }

  return { url, serviceRoleKey, missingVars, invalidReason };
}

function getSupabaseAdmin(config: SupabaseAdminConfig = getSupabaseAdminConfig()): SupabaseClient | null {
  if (config.missingVars.length > 0 || config.invalidReason) return null;
  return createClient(config.url, config.serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

async function applyProfileUpdate(
  supabaseAdmin: SupabaseClient,
  target: { userId?: string | null; customerId?: string | null },
  update: ReturnType<typeof buildResetProfileUpdate>
): Promise<void> {
  if (target.userId) {
    const { error } = await supabaseAdmin
      .from('profiles')
      .update(update)
      .eq('id', target.userId);
    if (error) {
      throw new Error(`Supabase profile update failed for userId: ${error.message}`);
    }
    return;
  }

  if (target.customerId) {
    const { error } = await supabaseAdmin
      .from('profiles')
      .update(update)
      .eq('stripe_customer_id', target.customerId);
    if (error) {
      throw new Error(`Supabase profile update failed for customerId: ${error.message}`);
    }
  }
}

async function startServer() {
  const app = express();
  app.set('trust proxy', true);

  const isProd = process.env.NODE_ENV === 'production';
  const distDir = path.resolve(__dirname, 'dist');
  const publicDir = path.resolve(__dirname, 'public');

  // IMPORTANT: Stripe webhook MUST receive raw unparsed Buffer before any JSON parser
  app.post(
    '/api/stripe-webhook',
    express.raw({ type: 'application/json' }),
    async (req, res) => {
      const stripeConfig = getStripeConfig();
      const stripe = getStripeClient(stripeConfig);
      const webhookSecret = (
        process.env.STRIPE_WH_SECRET?.trim() ||
        process.env.STRIPE_WEBHOOK_SECRET?.trim() ||
        ''
      );
      const adminConfig = getSupabaseAdminConfig();
      const supabaseAdmin = getSupabaseAdmin(adminConfig);

      if (!stripe || !webhookSecret) {
        const issues: string[] = [];
        if (stripeConfig.issue) issues.push(stripeConfig.issue);
        if (!webhookSecret) issues.push('manca STRIPE_WH_SECRET / STRIPE_WEBHOOK_SECRET');
        console.error(`[stripe-webhook] Configurazione Stripe non valida: ${issues.join('; ')}`);
        res.status(503).json({
          code: 'MISSING_SERVER_ENV',
          error: `Webhook Stripe non configurato correttamente lato server (${issues.join('; ')}).`,
        });
        return;
      }

      if (!supabaseAdmin) {
        const detail = adminConfig.invalidReason
          ? adminConfig.invalidReason
          : `mancano: ${adminConfig.missingVars.join(', ')}`;
        console.error(`[stripe-webhook] Configurazione Supabase admin non valida: ${detail}`);
        res.status(503).json({
          code: 'MISSING_SERVER_ENV',
          error: `Client admin Supabase non configurato correttamente lato server (${detail}).`,
        });
        return;
      }

      const signature = req.headers['stripe-signature'];
      if (typeof signature !== 'string' || !signature.trim()) {
        res.status(400).json({ error: 'Firma webhook Stripe mancante.' });
        return;
      }

      if (!Buffer.isBuffer(req.body)) {
        res.status(400).json({ error: 'Body raw non valido.' });
        return;
      }

      let event: Stripe.Event;
      try {
        event = stripe.webhooks.constructEvent(req.body, signature, webhookSecret);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Verifica firma fallita';
        console.error('[stripe-webhook] Signature verification failed:', msg);
        res.status(400).json({ error: 'Firma webhook non valida.' });
        return;
      }

      try {
        switch (event.type) {
          case 'checkout.session.completed': {
            const session = event.data.object as Stripe.Checkout.Session;
            const customerId =
              typeof session.customer === 'string'
                ? session.customer
                : session.customer?.id ?? null;

            let lineItemPriceId: string | null = session.metadata?.priceId ?? null;
            if (!lineItemPriceId) {
              try {
                const lineItems = await stripe.checkout.sessions.listLineItems(session.id, {
                  limit: 1,
                });
                lineItemPriceId = lineItems.data[0]?.price?.id ?? null;
              } catch {
                // Keep metadata fallback
              }
            }

            let subscriptionPeriodEndIso: string | null = null;
            const subscriptionId =
              typeof session.subscription === 'string'
                ? session.subscription
                : session.subscription?.id ?? null;

            if (subscriptionId) {
              try {
                const sub = await stripe.subscriptions.retrieve(subscriptionId);
                subscriptionPeriodEndIso = extractSubscriptionPeriodEndIso(
                  sub as unknown as {
                    current_period_end?: number | null;
                    items?: { data?: Array<{ current_period_end?: number | null }> } | null;
                  }
                );
              } catch {
                // Fallback to +30 days in mapper
              }
            }

            const mapped = buildProfileUpdateFromCheckoutSession({
              clientReferenceId: session.client_reference_id,
              customerId,
              metadata: session.metadata,
              lineItemPriceId,
              subscriptionPeriodEndIso,
            });

            if (mapped) {
              await applyProfileUpdate(
                supabaseAdmin,
                { userId: mapped.userId, customerId },
                mapped.update
              );
            }
            break;
          }

          case 'customer.subscription.updated': {
            const sub = event.data.object as Stripe.Subscription;
            const customerId =
              typeof sub.customer === 'string' ? sub.customer : sub.customer?.id ?? null;
            const priceId = sub.items?.data?.[0]?.price?.id ?? null;
            const periodEndIso = extractSubscriptionPeriodEndIso(
              sub as unknown as {
                current_period_end?: number | null;
                items?: { data?: Array<{ current_period_end?: number | null }> } | null;
              }
            );

            const mapped = buildProfileUpdateFromSubscription({
              status: sub.status,
              metadata: sub.metadata,
              priceId,
              customerId,
              periodEndIso,
            });

            if (mapped) {
              await applyProfileUpdate(
                supabaseAdmin,
                { userId: mapped.userId, customerId: mapped.customerId },
                mapped.update
              );
            }
            break;
          }

          case 'invoice.paid': {
            const invoice = event.data.object as Stripe.Invoice & {
              subscription?: string | Stripe.Subscription | null;
            };
            const customerId =
              typeof invoice.customer === 'string'
                ? invoice.customer
                : invoice.customer?.id ?? null;
            const subscriptionId =
              typeof invoice.subscription === 'string'
                ? invoice.subscription
                : invoice.subscription?.id ?? null;

            if (subscriptionId) {
              const sub = await stripe.subscriptions.retrieve(subscriptionId);
              const priceId = sub.items?.data?.[0]?.price?.id ?? null;
              const periodEndIso = extractSubscriptionPeriodEndIso(
                sub as unknown as {
                  current_period_end?: number | null;
                  items?: { data?: Array<{ current_period_end?: number | null }> } | null;
                }
              );

              const mapped = buildProfileUpdateFromSubscription({
                status: sub.status,
                metadata: sub.metadata,
                priceId,
                customerId,
                periodEndIso,
              });

              if (mapped) {
                await applyProfileUpdate(
                  supabaseAdmin,
                  { userId: mapped.userId, customerId: mapped.customerId },
                  mapped.update
                );
              }
            }
            break;
          }

          case 'customer.subscription.deleted': {
            const sub = event.data.object as Stripe.Subscription;
            const customerId =
              typeof sub.customer === 'string' ? sub.customer : sub.customer?.id ?? null;
            const userId = (sub.metadata?.userId || '').trim() || null;

            if (userId || customerId) {
              await applyProfileUpdate(
                supabaseAdmin,
                { userId, customerId },
                buildResetProfileUpdate()
              );
            }
            break;
          }

          default:
            break;
        }

        res.status(200).json({ received: true });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Errore interno webhook';
        console.error('[stripe-webhook] Processing failed:', msg);
        res.status(500).json({ error: 'Errore durante la sincronizzazione del piano.' });
      }
    }
  );

  const verifyRequestUser = async (
    routeTag: string,
    req: express.Request,
    res: express.Response
  ): Promise<{
    supabaseAdmin: SupabaseClient;
    userId: string;
    email: string;
  } | null> => {
    const adminConfig = getSupabaseAdminConfig();
    const supabaseAdmin = getSupabaseAdmin(adminConfig);
    if (!supabaseAdmin) {
      const detail = adminConfig.invalidReason
        ? adminConfig.invalidReason
        : `mancano ${adminConfig.missingVars.join(', ')}`;
      console.error(`[${routeTag}] Configurazione Supabase non valida: ${detail}`);
      res.status(503).json({
        code: 'MISSING_SERVER_ENV',
        missingEnv: adminConfig.missingVars,
        error: `Configurazione server Supabase non valida: ${detail}.`,
      });
      return null;
    }

    const authHeader = req.headers.authorization;
    if (typeof authHeader !== 'string' || !authHeader.startsWith('Bearer ')) {
      console.warn(`[${routeTag}] Header Authorization Bearer mancante.`);
      res.status(401).json({
        code: 'AUTH_SESSION_MISSING',
        error: 'Sessione utente mancante. Effettua nuovamente l’accesso.',
      });
      return null;
    }

    const token = authHeader.slice('Bearer '.length).trim();
    if (!token) {
      console.warn(`[${routeTag}] Access token Bearer vuoto.`);
      res.status(401).json({
        code: 'AUTH_SESSION_MISSING',
        error: 'Sessione utente mancante. Effettua nuovamente l’accesso.',
      });
      return null;
    }

    const { data: userData, error: authError } = await supabaseAdmin.auth.getUser(token);
    if (authError || !userData?.user) {
      const status = authError?.status;
      const code = authError?.code;
      const rawMessage = authError?.message || 'Utente non trovato';
      const lowerMessage = rawMessage.toLowerCase();

      console.error(`[${routeTag}] Verifica token Supabase fallita:`, {
        status,
        code,
        message: rawMessage,
      });

      const isServerOrConfigError =
        (typeof status === 'number' && status >= 500) ||
        lowerMessage.includes('invalid api key') ||
        lowerMessage.includes('apikey') ||
        lowerMessage.includes('fetch failed') ||
        lowerMessage.includes('network');

      if (isServerOrConfigError) {
        res.status(503).json({
          code: 'SUPABASE_AUTH_CONFIG_ERROR',
          error:
            'Impossibile verificare la sessione per un errore di configurazione o connessione a Supabase lato server (verifica SUPABASE_URL / VITE_SUPABASE_URL e SUPABASE_ADMIN_KEY / SUPABASE_SERVICE_ROLE_KEY).',
        });
        return null;
      }

      res.status(401).json({
        code: 'AUTH_SESSION_INVALID',
        error: 'Sessione non valida o scaduta. Effettua nuovamente l’accesso.',
      });
      return null;
    }

    return {
      supabaseAdmin,
      userId: userData.user.id,
      email: userData.user.email ?? '',
    };
  };

  // Route-scoped JSON parser so raw body remains untouched on /api/stripe-webhook
  app.post('/api/create-checkout-session', express.json(), async (req, res) => {
    const stripeConfig = getStripeConfig();
    const stripe = getStripeClient(stripeConfig);
    if (!stripe) {
      const detail = stripeConfig.issue ?? 'manca STRIPE_API_SECRET / STRIPE_SECRET_KEY';
      console.error(`[create-checkout-session] Configurazione Stripe non valida: ${detail}`);
      res.status(503).json({
        code: 'MISSING_STRIPE_SECRET_KEY',
        missingEnv: ['STRIPE_API_SECRET / STRIPE_SECRET_KEY'],
        error: `Configurazione server Stripe non valida: ${detail}.`,
      });
      return;
    }

    const body = (req.body ?? {}) as {
      priceId?: unknown;
      userId?: unknown;
      userEmail?: unknown;
    };

    const resolvedPrice = resolveStripePrice(body.priceId);
    if (!resolvedPrice) {
      res.status(400).json({
        error: 'Identificativo piano (priceId) non valido o non autorizzato.',
      });
      return;
    }

    const auth = await verifyRequestUser('create-checkout-session', req, res);
    if (!auth) return;

    if (auth.email.trim().toLowerCase() !== 'roccozemari08@gmail.com') {
      res.status(403).json({
        code: 'TESTER_ONLY_PAYMENTS',
        error: 'I pagamenti di test sono consentiti esclusivamente all’account tester autorizzato (roccozemari08@gmail.com).',
      });
      return;
    }

    const verifiedUserId = auth.userId;
    const verifiedEmail =
      auth.email || (typeof body.userEmail === 'string' ? body.userEmail.trim() : '');

    if (!verifiedUserId) {
      res.status(400).json({
        error: 'Identificativo utente mancante. Effettua l’accesso prima di procedere.',
      });
      return;
    }

    const origin = resolveSafeAppOrigin({
      envAppUrl: process.env.APP_URL,
      originHeader: typeof req.headers.origin === 'string' ? req.headers.origin : undefined,
      hostHeader:
        typeof req.headers['x-forwarded-host'] === 'string'
          ? req.headers['x-forwarded-host']
          : req.headers.host,
      forwardedProto:
        typeof req.headers['x-forwarded-proto'] === 'string'
          ? req.headers['x-forwarded-proto']
          : undefined,
      protocol: req.protocol,
    });

    const metadata = {
      userId: verifiedUserId,
      planId: resolvedPrice.planId,
      billingMode: resolvedPrice.billingMode,
      priceId: resolvedPrice.priceId,
    };

    try {
      const lineItem: Stripe.Checkout.SessionCreateParams.LineItem = resolvedPrice.priceId.startsWith('prod_')
        ? {
            price_data: {
              currency: 'eur',
              product: resolvedPrice.priceId,
              unit_amount:
                resolvedPrice.priceId === 'prod_VuI73cvBIsjTxl'
                  ? 2200
                  : resolvedPrice.priceId === 'prod_BrightAnnual'
                    ? 4400
                    : 6600,
              recurring: { interval: 'year' as const },
            },
            quantity: 1,
          }
        : { price: resolvedPrice.priceId, quantity: 1 };

      const sessionParams: Stripe.Checkout.SessionCreateParams = {
        mode: resolvedPrice.checkoutMode,
        line_items: [lineItem],
        client_reference_id: verifiedUserId,
        metadata,
        success_url: `${origin}/store?checkout=success`,
        cancel_url: `${origin}/store?checkout=cancel`,
      };

      if (verifiedEmail) {
        sessionParams.customer_email = verifiedEmail;
      }

      if (resolvedPrice.checkoutMode === 'subscription') {
        sessionParams.subscription_data = { metadata };
      }

      const session = await stripe.checkout.sessions.create(sessionParams);

      if (!session.url) {
        res.status(502).json({
          error: 'Stripe non ha restituito un URL di pagamento valido.',
        });
        return;
      }

      res.status(200).json({ url: session.url });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Errore creazione sessione Stripe';
      console.error('[create-checkout-session] Stripe error:', msg);
      res.status(502).json({
        error: 'Impossibile avviare la sessione di pagamento Stripe in questo momento.',
      });
    }
  });

  app.post('/api/create-portal-session', express.json(), async (req, res) => {
    const stripeConfig = getStripeConfig();
    const stripe = getStripeClient(stripeConfig);
    if (!stripe) {
      const detail = stripeConfig.issue ?? 'manca STRIPE_API_SECRET / STRIPE_SECRET_KEY';
      console.error(`[create-portal-session] Configurazione Stripe non valida: ${detail}`);
      res.status(503).json({
        code: 'MISSING_STRIPE_SECRET_KEY',
        missingEnv: ['STRIPE_API_SECRET / STRIPE_SECRET_KEY'],
        error: `Configurazione server Stripe non valida: ${detail}.`,
      });
      return;
    }

    const auth = await verifyRequestUser('create-portal-session', req, res);
    if (!auth) return;

    let stripeCustomerId: string | null = null;
    try {
      const { data: profileRow, error: profileError } = await auth.supabaseAdmin
        .from('profiles')
        .select('stripe_customer_id')
        .eq('id', auth.userId)
        .maybeSingle();

      if (profileError) {
        console.error('[create-portal-session] Errore lettura profilo Supabase:', profileError.message);
        res.status(502).json({
          error: 'Impossibile verificare i dati dell’abbonamento in questo momento. Riprova tra poco.',
        });
        return;
      }

      const rawCustomerId = profileRow?.stripe_customer_id;
      if (typeof rawCustomerId === 'string' && rawCustomerId.trim()) {
        stripeCustomerId = rawCustomerId.trim();
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Errore lettura profilo';
      console.error('[create-portal-session] Eccezione lettura profilo Supabase:', msg);
      res.status(502).json({
        error: 'Impossibile verificare i dati dell’abbonamento in questo momento. Riprova tra poco.',
      });
      return;
    }

    if (!stripeCustomerId) {
      res.status(400).json({
        code: 'NO_STRIPE_CUSTOMER',
        error:
          'Nessun cliente Stripe associato a questo account. La gestione dell’abbonamento è disponibile solo per gli abbonamenti mensili attivi.',
      });
      return;
    }

    const origin = resolveSafeAppOrigin({
      envAppUrl: process.env.APP_URL,
      originHeader: typeof req.headers.origin === 'string' ? req.headers.origin : undefined,
      hostHeader:
        typeof req.headers['x-forwarded-host'] === 'string'
          ? req.headers['x-forwarded-host']
          : req.headers.host,
      forwardedProto:
        typeof req.headers['x-forwarded-proto'] === 'string'
          ? req.headers['x-forwarded-proto']
          : undefined,
      protocol: req.protocol,
    });

    try {
      const portalSession = await stripe.billingPortal.sessions.create({
        customer: stripeCustomerId,
        return_url: `${origin}/store`,
      });

      if (!portalSession.url) {
        res.status(502).json({
          error: 'Stripe non ha restituito un URL valido per il portale clienti.',
        });
        return;
      }

      res.status(200).json({ url: portalSession.url });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Errore creazione portale Stripe';
      console.error('[create-portal-session] Stripe error:', msg);
      res.status(502).json({
        error:
          'Impossibile aprire il portale clienti Stripe in questo momento. Verifica che il Customer Portal sia attivo nella dashboard Stripe.',
      });
    }
  });

  const sendStaticMetaFile = (
    filename: string,
    contentType: string,
    res: express.Response
  ) => {
    const candidate = isProd
      ? path.join(distDir, filename)
      : path.join(publicDir, filename);
    const fallback = path.join(publicDir, filename);
    const target = fs.existsSync(candidate) ? candidate : fallback;

    if (!fs.existsSync(target)) {
      res.status(404).type('text/plain; charset=utf-8').send('Not Found');
      return;
    }

    res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.sendFile(target);
  };

  // Explicit SEO routes before static/SPA fallbacks so they never return index.html
  app.get('/sitemap.xml', (_req, res) => {
    sendStaticMetaFile('sitemap.xml', 'application/xml; charset=utf-8', res);
  });

  app.get('/robots.txt', (_req, res) => {
    sendStaticMetaFile('robots.txt', 'text/plain; charset=utf-8', res);
  });

  const injectStoreSeoHtml = (html: string): string => {
    const storeTitle = 'Store Premium | PDF Editor Veloce';
    const storeDesc =
      'Anteprima dei piani Premium di PDF Editor Veloce: Ultra Light, Bright e Luminous, pass di 30 giorni, acquisti permanenti e integrazioni gratuite con Google Drive, OneDrive e Dropbox.';
    const storeUrl = 'https://velocepdf.ai.studio/store';

    return html
      .replace(/<title>[\s\S]*?<\/title>/, `<title>${storeTitle}</title>`)
      .replace(
        /<meta name="description" content="[^"]*"\s*\/>/,
        `<meta name="description" content="${storeDesc}" />`
      )
      .replace(
        /<meta name="robots" content="[^"]*"\s*\/>/,
        '<meta name="robots" content="noindex, nofollow" />'
      )
      .replace(
        /<link rel="canonical" href="[^"]*"\s*\/>/,
        `<link rel="canonical" href="${storeUrl}" />`
      )
      .replace(
        /<meta property="og:url" content="[^"]*"\s*\/>/,
        `<meta property="og:url" content="${storeUrl}" />`
      )
      .replace(
        /<meta property="og:title" content="[^"]*"\s*\/>/,
        `<meta property="og:title" content="${storeTitle}" />`
      )
      .replace(
        /<meta property="og:description" content="[^"]*"\s*\/>/,
        `<meta property="og:description" content="${storeDesc}" />`
      )
      .replace(
        /<meta name="twitter:title" content="[^"]*"\s*\/>/,
        `<meta name="twitter:title" content="${storeTitle}" />`
      )
      .replace(
        /<meta name="twitter:description" content="[^"]*"\s*\/>/,
        `<meta name="twitter:description" content="${storeDesc}" />`
      )
      .replace(/\s*<script type="application\/ld\+json">[\s\S]*?<\/script>/, '')
      .replace(
        /<noscript>[\s\S]*?<\/noscript>/,
        `<noscript><main><h1>Store Premium — PDF Editor Veloce</h1><p>${storeDesc}</p><p>Questa sezione è un’anteprima informativa (Fase A): pagamenti, account e collegamenti OAuth ai servizi cloud esterni non sono ancora attivi.</p><p><a href="/">Torna all’editor PDF gratuito</a></p></main></noscript>`
      );
  };

  if (isProd) {
    app.get(['/store', '/store/'], (_req, res) => {
      const indexPath = path.join(distDir, 'index.html');
      if (!fs.existsSync(indexPath)) {
        res.status(404).type('text/plain; charset=utf-8').send('Not Found');
        return;
      }
      const rawHtml = fs.readFileSync(indexPath, 'utf-8');
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('X-Robots-Tag', 'noindex, nofollow');
      res.setHeader('Cache-Control', 'no-cache');
      res.send(injectStoreSeoHtml(rawHtml));
    });

    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });

    app.get(['/store', '/store/'], async (req, res, next) => {
      try {
        const indexPath = path.resolve(__dirname, 'index.html');
        const template = fs.readFileSync(indexPath, 'utf-8');
        const transformed = await vite.transformIndexHtml(req.originalUrl, template);
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.setHeader('X-Robots-Tag', 'noindex, nofollow');
        res.setHeader('Cache-Control', 'no-cache');
        res.send(injectStoreSeoHtml(transformed));
      } catch (err) {
        vite.ssrFixStacktrace(err as Error);
        next(err);
      }
    });

    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Veloce PDF Editor server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
