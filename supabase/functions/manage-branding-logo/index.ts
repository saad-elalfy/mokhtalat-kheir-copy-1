// Supabase Edge Function: manage-branding-logo (Pre-Launch Enhancement 01)
// Handles upload/replace (POST) and removal (DELETE) of the application logo strictly for active System Admins:
//   1. Caller JWT authenticity + active is_system_admin verification via DB RPC (`get_app_branding_admin`).
//   2. Server-side size limit enforcement (<= 2 MB).
//   3. Server-side content validation via magic bytes (PNG, JPEG, WebP ONLY).
//   4. Explicit rejection of SVG, XML, HTML, scripts, and executable payloads (MZ/ELF/etc.).
//   5. Dedicated `app-branding` Storage bucket with randomized UUID filenames.
//   6. Calls audited RPCs using caller JWT so `audit_log.actor_id` records the real System Admin.
//   7. Cleans up replaced/removed logo objects and keeps SUPABASE_SERVICE_ROLE_KEY strictly server-side.

// @ts-expect-error Deno URL import resolved in Supabase Edge Runtime
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

declare const Deno: {
  serve: (handler: (req: Request) => Promise<Response> | Response) => void;
  env: { get: (name: string) => string | undefined };
};

const BUCKET = 'app-branding';
const MAX_LOGO_BYTES = 2 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);
const SAFE_LOGO_PATH_RE =
  /^logos\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpg|webp)$/;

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
  const allow = isAllowed
    ? origin
    : configuredOrigin || 'https://ais-dev-zdij3lxdpdb36dvgn36p34-136308452491.europe-west2.run.app';
  return {
    'Access-Control-Allow-Origin': allow,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, DELETE, OPTIONS',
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

function hasTextMarkupHeader(bytes: Uint8Array): boolean {
  const sampleLen = Math.min(bytes.byteLength, 512);
  let text = '';
  for (let i = 0; i < sampleLen; i++) {
    text += String.fromCharCode(bytes[i]);
  }
  const lower = text.trimStart().toLowerCase();
  return (
    lower.includes('<svg') ||
    lower.includes('<?xml') ||
    lower.includes('<!doctype') ||
    lower.includes('<html') ||
    lower.includes('<script') ||
    lower.startsWith('#!')
  );
}

function detectImageFormat(bytes: Uint8Array): { mime: 'image/png' | 'image/jpeg' | 'image/webp'; ext: 'png' | 'jpg' | 'webp' } | null {
  if (bytes.byteLength < 12) return null;
  if (hasTextMarkupHeader(bytes)) return null;

  // Reject PE (MZ), ELF, Mach-O, ZIP/JAR, PDF headers explicitly
  if (bytes[0] === 0x4d && bytes[1] === 0x5a) return null; // MZ
  if (bytes[0] === 0x7f && bytes[1] === 0x45 && bytes[2] === 0x4c && bytes[3] === 0x46) return null; // ELF
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) return null; // PK/ZIP
  if (bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46) return null; // %PDF

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return { mime: 'image/png', ext: 'png' };
  }

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { mime: 'image/jpeg', ext: 'jpg' };
  }

  // WebP: RIFF....WEBP
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return { mime: 'image/webp', ext: 'webp' };
  }

  return null;
}

function normalizeDeclaredMime(raw: string): string {
  const lower = raw.trim().toLowerCase();
  if (lower === 'image/jpg') return 'image/jpeg';
  return lower;
}

Deno.serve(async (req: Request) => {
  const cors = buildCorsHeaders(req);

  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: cors });
  }
  if (req.method !== 'POST' && req.method !== 'DELETE') {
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

  const callerClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // Fail-closed authorization check using caller JWT against DB RBAC
  const { data: userData, error: userErr } = await callerClient.auth.getUser();
  if (userErr || !userData?.user) {
    return jsonResponse({ error: 'جلسة الدخول غير صالحة أو منتهية.' }, 401, cors);
  }

  const { error: adminCheckErr } = await callerClient.rpc('get_app_branding_admin');
  if (adminCheckErr) {
    const denied = adminCheckErr.code === '42501';
    return jsonResponse(
      {
        error: denied
          ? 'غير مصرح لك بتعديل شعار التطبيق. هذه الصلاحية لمدير النظام فقط.'
          : 'تعذر التحقق من صلاحية مدير النظام.',
      },
      denied ? 403 : 400,
      cors
    );
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  if (req.method === 'DELETE') {
    const { data: removedRows, error: removeErr } = await callerClient.rpc('remove_app_branding_logo');
    if (removeErr || !Array.isArray(removedRows) || !removedRows[0]) {
      return jsonResponse({ error: removeErr?.message || 'تعذر إزالة الشعار.' }, 400, cors);
    }
    const row = removedRows[0] as Record<string, unknown>;
    const oldPath = typeof row.previous_storage_path === 'string' ? row.previous_storage_path : null;
    if (oldPath && SAFE_LOGO_PATH_RE.test(oldPath)) {
      await adminClient.storage.from(BUCKET).remove([oldPath]);
    }
    const { previous_storage_path: _omit, ...publicRow } = row;
    return jsonResponse({ branding: publicRow }, 200, cors);
  }

  // POST: Validate and upload new logo
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return jsonResponse({ error: 'بيانات رفع الشعار غير صالحة.' }, 400, cors);
  }

  const file = form.get('file');
  if (!(file instanceof File)) {
    return jsonResponse({ error: 'يرجى اختيار ملف صورة للشعار.' }, 400, cors);
  }

  if (file.size <= 0) {
    return jsonResponse({ error: 'ملف الصورة فارغ.' }, 400, cors);
  }
  if (file.size > MAX_LOGO_BYTES) {
    return jsonResponse({ error: 'حجم الشعار يتجاوز الحد الأقصى المسموح به (2 ميجابايت).' }, 413, cors);
  }

  const lowerName = (file.name ?? '').trim().toLowerCase();
  const declaredMime = normalizeDeclaredMime(file.type ?? '');
  if (declaredMime.includes('svg') || lowerName.endsWith('.svg') || lowerName.endsWith('.svgz')) {
    return jsonResponse({ error: 'ملفات SVG غير مسموح بها لأسباب أمنية. استخدم PNG أو JPG أو WebP.' }, 415, cors);
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes.byteLength <= 0 || bytes.byteLength > MAX_LOGO_BYTES) {
    return jsonResponse({ error: 'حجم الشعار غير صالح أو يتجاوز 2 ميجابايت.' }, 413, cors);
  }

  const detected = detectImageFormat(bytes);
  if (!detected) {
    return jsonResponse(
      { error: 'محتوى الملف غير مدعوم أو تالف. يُسمح فقط بصور PNG أو JPG أو WebP حقيقية.' },
      415,
      cors
    );
  }

  if (declaredMime !== '' && (!ALLOWED_MIME_TYPES.has(declaredMime) || declaredMime !== detected.mime)) {
    return jsonResponse(
      { error: 'نوع الملف المعلن لا يطابق محتواه الفعلي. يرجى رفع صورة PNG أو JPG أو WebP سليمة.' },
      415,
      cors
    );
  }

  const storagePath = `logos/${crypto.randomUUID()}.${detected.ext}`;

  const { error: uploadErr } = await adminClient.storage.from(BUCKET).upload(storagePath, bytes, {
    contentType: detected.mime,
    cacheControl: '31536000',
    upsert: false,
  });

  if (uploadErr) {
    return jsonResponse({ error: 'تعذر حفظ ملف الشعار في مساحة التخزين.' }, 500, cors);
  }

  const { data: urlData } = adminClient.storage.from(BUCKET).getPublicUrl(storagePath);
  const logoUrl = urlData?.publicUrl;
  if (!logoUrl || !logoUrl.startsWith('https://')) {
    await adminClient.storage.from(BUCKET).remove([storagePath]);
    return jsonResponse({ error: 'تعذر إنشاء رابط الشعار.' }, 500, cors);
  }

  const { data: savedRows, error: rpcErr } = await callerClient.rpc('set_app_branding_logo', {
    p_storage_path: storagePath,
    p_logo_url: logoUrl,
    p_mime_type: detected.mime,
    p_size_bytes: bytes.byteLength,
  });

  if (rpcErr || !Array.isArray(savedRows) || !savedRows[0]) {
    // Roll back uploaded object to avoid orphans
    await adminClient.storage.from(BUCKET).remove([storagePath]);
    return jsonResponse({ error: rpcErr?.message || 'تعذر حفظ بيانات الشعار في قاعدة البيانات.' }, 400, cors);
  }

  const row = savedRows[0] as Record<string, unknown>;
  const oldPath = typeof row.previous_storage_path === 'string' ? row.previous_storage_path : null;
  if (oldPath && oldPath !== storagePath && SAFE_LOGO_PATH_RE.test(oldPath)) {
    await adminClient.storage.from(BUCKET).remove([oldPath]);
  }

  const { previous_storage_path: _omit, ...publicRow } = row;
  return jsonResponse({ branding: publicRow }, 200, cors);
});
