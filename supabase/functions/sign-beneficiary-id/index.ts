// Supabase Edge Function: sign-beneficiary-id (T019 / F-01 / DEC-050 / PM #24)
// Issues a short-lived (60s) signed URL ONLY after verifying:
//   1. Caller JWT authenticity.
//   2. Active user + campaign admin OR supervisor with explicit grant_id_view = true
//      via trusted DB RPC `authorize_beneficiary_id_view_info` (which ALSO writes an
//      immutable `sensitive_access_log` entry for both allowed and denied attempts).
//   3. Zero raw image bytes logged or transmitted in JSON responses.
//   4. SUPABASE_SERVICE_ROLE_KEY stays strictly server-side in Edge Function secrets.

// @ts-expect-error Deno URL import resolved in Supabase Edge Runtime
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

declare const Deno: {
  serve: (handler: (req: Request) => Promise<Response> | Response) => void;
  env: { get: (name: string) => string | undefined };
};

const SIGNED_URL_TTL_SECONDS = 60;
const BUCKET = 'beneficiary-ids';

const DEFAULT_ALLOWED_ORIGINS = new Set([
  'https://ais-dev-zdij3lxdpdb36dvgn36p34-136308452491.europe-west2.run.app',
  'https://ais-pre-zdij3lxdpdb36dvgn36p34-136308452491.europe-west2.run.app',
]);

function buildCorsHeaders(req: Request): HeadersInit {
  const configuredOrigin = (Deno.env.get('APP_ORIGIN') ?? '').trim();
  const origin = (req.headers.get('origin') ?? '').trim();
  const isAllowed =
    (configuredOrigin !== '' && origin === configuredOrigin) ||
    DEFAULT_ALLOWED_ORIGINS.has(origin);
  const allow = isAllowed ? origin : configuredOrigin || 'https://ais-dev-zdij3lxdpdb36dvgn36p34-136308452491.europe-west2.run.app';
  return {
    'Access-Control-Allow-Origin': allow,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Cache-Control': 'no-store',
    Vary: 'Origin',
  };
}

function jsonResponse(body: Record<string, unknown>, status: number, headers: HeadersInit): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...headers, 'Content-Type': 'application/json; charset=utf-8' },
  });
}

Deno.serve(async (req: Request) => {
  const cors = buildCorsHeaders(req);

  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: cors });
  }
  if (req.method !== 'POST') {
    return jsonResponse({ error: 'طريقة الطلب غير مدعومة.' }, 405, cors);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const authHeader = req.headers.get('Authorization');

  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    return jsonResponse({ error: 'إعدادات الخادم غير مكتملة.' }, 500, cors);
  }
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return jsonResponse({ error: 'مطلوب تسجيل الدخول أولاً.' }, 401, cors);
  }

  let payload: { campaignId?: unknown; documentId?: unknown };
  try {
    payload = await req.json();
  } catch {
    return jsonResponse({ error: 'بيانات الطلب غير صالحة.' }, 400, cors);
  }

  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const campaignId = typeof payload.campaignId === 'string' ? payload.campaignId.trim() : '';
  const documentId = typeof payload.documentId === 'string' ? payload.documentId.trim() : '';
  if (!uuidRegex.test(campaignId) || !uuidRegex.test(documentId)) {
    return jsonResponse({ error: 'معرّف الحملة أو المستند غير صالح.' }, 400, cors);
  }

  // Verify caller authorization & write immutable access audit log using caller JWT
  const callerClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: authRows, error: authErr } = await callerClient.rpc(
    'authorize_beneficiary_id_view_info',
    {
      p_campaign_id: campaignId,
      p_document_id: documentId,
    }
  );

  if (authErr || !Array.isArray(authRows) || !authRows[0]?.private_storage_key) {
    const denied = authErr?.code === '42501';
    return jsonResponse(
      {
        error: denied
          ? 'غير مصرح لك بعرض صورة البطاقة القومية. رفع الصورة لا يمنح صلاحية العرض.'
          : 'تعذر التحقق من صلاحية عرض المستند.',
      },
      denied ? 403 : 400,
      cors
    );
  }

  const storageKey = String(authRows[0].private_storage_key);
  if (!storageKey || storageKey.includes('..')) {
    return jsonResponse({ error: 'مسار المستند غير صالح.' }, 400, cors);
  }

  // Mint short-lived signed URL strictly via server-side service role key
  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: signed, error: signErr } = await adminClient.storage
    .from(BUCKET)
    .createSignedUrl(storageKey, SIGNED_URL_TTL_SECONDS);

  if (signErr || !signed?.signedUrl) {
    return jsonResponse({ error: 'تعذر إنشاء رابط العرض المؤقت.' }, 500, cors);
  }

  return jsonResponse(
    {
      signedUrl: signed.signedUrl,
      expiresInSeconds: SIGNED_URL_TTL_SECONDS,
    },
    200,
    cors
  );
});
