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

function normalizeOrigin(raw: string): string {
  return raw.trim().replace(/\/+$/, '');
}

function getAllowedOrigins(): Set<string> {
  const allowed = new Set(DEFAULT_ALLOWED_ORIGINS);
  const configured = (Deno.env.get('APP_ORIGIN') ?? '').trim();
  if (configured !== '') {
    for (const part of configured.split(',')) {
      const origin = normalizeOrigin(part);
      if (origin !== '' && origin !== '*' && origin.startsWith('https://')) {
        allowed.add(origin);
      }
    }
  }
  return allowed;
}

function buildCorsHeaders(req: Request): { headers: HeadersInit; originAllowed: boolean } {
  const allowedOrigins = getAllowedOrigins();
  const origin = normalizeOrigin(req.headers.get('origin') ?? '');
  const originAllowed = origin === '' || allowedOrigins.has(origin);
  const baseHeaders: Record<string, string> = {
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, DELETE, OPTIONS',
    'Cache-Control': 'no-store',
    Vary: 'Origin',
  };
  if (origin !== '' && originAllowed) {
    baseHeaders['Access-Control-Allow-Origin'] = origin;
  }
  return { headers: baseHeaders, originAllowed };
}

function jsonResponse(body: Record<string, unknown>, status: number, headers: HeadersInit): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...headers, 'Content-Type': 'application/json; charset=utf-8' },
  });
}

function readUint16BE(bytes: Uint8Array, offset: number): number {
  return (bytes[offset] << 8) | bytes[offset + 1];
}

function readUint32BE(bytes: Uint8Array, offset: number): number {
  return (
    ((bytes[offset] << 24) |
      (bytes[offset + 1] << 16) |
      (bytes[offset + 2] << 8) |
      bytes[offset + 3]) >>>
    0
  );
}

function readUint32LE(bytes: Uint8Array, offset: number): number {
  return (
    (bytes[offset] |
      (bytes[offset + 1] << 8) |
      (bytes[offset + 2] << 16) |
      (bytes[offset + 3] << 24)) >>>
    0
  );
}

function readAscii(bytes: Uint8Array, offset: number, length: number): string {
  let out = '';
  for (let i = 0; i < length; i++) {
    out += String.fromCharCode(bytes[offset + i]);
  }
  return out;
}

function isAsciiLetters(bytes: Uint8Array, offset: number, length: number): boolean {
  for (let i = 0; i < length; i++) {
    const c = bytes[offset + i];
    const isUpper = c >= 0x41 && c <= 0x5a;
    const isLower = c >= 0x61 && c <= 0x7a;
    if (!isUpper && !isLower) return false;
  }
  return true;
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

function containsDangerousMarkup(bytes: Uint8Array, start: number, end: number): boolean {
  const sliceEnd = Math.min(end, bytes.byteLength);
  let text = '';
  for (let i = start; i < sliceEnd; i++) {
    text += String.fromCharCode(bytes[i]);
  }
  const lower = text.toLowerCase();
  return lower.includes('<script') || lower.includes('<svg') || lower.includes('<html');
}

function isValidPng(bytes: Uint8Array): boolean {
  // Minimum valid PNG requires signature (8) + IHDR chunk (25) + IDAT chunk (12+) + IEND chunk (12)
  if (bytes.byteLength < 57) return false;
  if (
    bytes[0] !== 0x89 ||
    bytes[1] !== 0x50 ||
    bytes[2] !== 0x4e ||
    bytes[3] !== 0x47 ||
    bytes[4] !== 0x0d ||
    bytes[5] !== 0x0a ||
    bytes[6] !== 0x1a ||
    bytes[7] !== 0x0a
  ) {
    return false;
  }

  // First chunk must be IHDR (length = 13)
  const ihdrLen = readUint32BE(bytes, 8);
  const ihdrType = readAscii(bytes, 12, 4);
  if (ihdrLen !== 13 || ihdrType !== 'IHDR') return false;

  const width = readUint32BE(bytes, 16);
  const height = readUint32BE(bytes, 20);
  const bitDepth = bytes[24];
  const colorType = bytes[25];
  const compression = bytes[26];
  const filter = bytes[27];
  const interlace = bytes[28];

  if (width < 1 || height < 1) return false;
  if (compression !== 0 || filter !== 0 || (interlace !== 0 && interlace !== 1)) return false;

  const validBitDepths: Record<number, number[]> = {
    0: [1, 2, 4, 8, 16], // Grayscale
    2: [8, 16], // RGB
    3: [1, 2, 4, 8], // Indexed palette (supports transparency via tRNS)
    4: [8, 16], // Grayscale + Alpha
    6: [8, 16], // RGBA (transparent PNG)
  };
  const allowedDepths = validBitDepths[colorType];
  if (!allowedDepths || !allowedDepths.includes(bitDepth)) return false;

  // Walk PNG chunks safely; allows standard metadata chunks (incl. iTXt XMP <?xml)
  let offset = 33; // 8 (sig) + 4 (len) + 4 (IHDR) + 13 (data) + 4 (CRC)
  let hasIdat = false;
  while (offset + 12 <= bytes.byteLength) {
    const chunkLen = readUint32BE(bytes, offset);
    if (!isAsciiLetters(bytes, offset + 4, 4)) return false;
    const chunkType = readAscii(bytes, offset + 4, 4);
    const nextOffset = offset + 12 + chunkLen;
    if (nextOffset > bytes.byteLength) return false;

    if (chunkType === 'IHDR') return false; // Duplicate IHDR is invalid
    if (chunkType === 'IDAT') hasIdat = true;
    if (chunkType === 'IEND') {
      if (chunkLen !== 0 || !hasIdat) return false;
      if (nextOffset < bytes.byteLength && containsDangerousMarkup(bytes, nextOffset, Math.min(bytes.byteLength, nextOffset + 1024))) {
        return false;
      }
      return true;
    }

    offset = nextOffset;
  }

  return false;
}

function isValidJpeg(bytes: Uint8Array): boolean {
  if (bytes.byteLength < 12) return false;
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) return false;

  let offset = 2;
  let hasSof = false;

  while (offset < bytes.byteLength) {
    if (bytes[offset] !== 0xff) return false;
    while (offset < bytes.byteLength && bytes[offset] === 0xff) offset++;
    if (offset >= bytes.byteLength) return false;

    const marker = bytes[offset++];
    if (marker === 0x00) return false;
    if (marker === 0xd9) return false; // EOI before SOS
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      continue;
    }

    if (offset + 2 > bytes.byteLength) return false;
    const segLen = readUint16BE(bytes, offset);
    if (segLen < 2 || offset + segLen > bytes.byteLength) return false;

    // SOF frame header (baseline, extended, progressive, lossless, etc.)
    const isSof =
      (marker >= 0xc0 && marker <= 0xc3) ||
      (marker >= 0xc5 && marker <= 0xc7) ||
      (marker >= 0xc9 && marker <= 0xcb) ||
      (marker >= 0xcd && marker <= 0xcf);
    if (isSof) {
      if (segLen < 8) return false;
      const height = readUint16BE(bytes, offset + 3);
      const width = readUint16BE(bytes, offset + 5);
      if (width < 1 || height < 1) return false;
      hasSof = true;
    }

    if (marker === 0xda) {
      // SOS reached: compressed entropy scan follows; do not inspect scan bytes as text
      return hasSof;
    }

    offset += segLen;
  }

  return false;
}

function isValidWebp(bytes: Uint8Array): boolean {
  if (bytes.byteLength < 20) return false;
  if (
    bytes[0] !== 0x52 ||
    bytes[1] !== 0x49 ||
    bytes[2] !== 0x46 ||
    bytes[3] !== 0x46 ||
    bytes[8] !== 0x57 ||
    bytes[9] !== 0x45 ||
    bytes[10] !== 0x42 ||
    bytes[11] !== 0x50
  ) {
    return false;
  }

  const riffSize = readUint32LE(bytes, 4);
  if (riffSize < 12 || riffSize + 8 > bytes.byteLength) return false;

  const fourCC = readAscii(bytes, 12, 4);
  const chunkSize = readUint32LE(bytes, 16);
  const paddedChunkEnd = 20 + chunkSize;
  if (paddedChunkEnd > bytes.byteLength) return false;

  if (fourCC === 'VP8 ') {
    if (chunkSize < 10 || bytes.byteLength < 30) return false;
    // Keyframe start code 9d 01 2a
    if (bytes[23] !== 0x9d || bytes[24] !== 0x01 || bytes[25] !== 0x2a) return false;
    const width = (bytes[26] | (bytes[27] << 8)) & 0x3fff;
    const height = (bytes[28] | (bytes[29] << 8)) & 0x3fff;
    return width >= 1 && height >= 1;
  }

  if (fourCC === 'VP8L') {
    if (chunkSize < 5 || bytes.byteLength < 25) return false;
    if (bytes[20] !== 0x2f) return false;
    const b1 = bytes[21];
    const b2 = bytes[22];
    const b3 = bytes[23];
    const b4 = bytes[24];
    const width = 1 + (b1 | ((b2 & 0x3f) << 8));
    const height = 1 + (((b2 & 0xc0) >> 6) | (b3 << 2) | ((b4 & 0x0f) << 10));
    return width >= 1 && height >= 1;
  }

  if (fourCC === 'VP8X') {
    if (chunkSize !== 10 || bytes.byteLength < 30) return false;
    const width = 1 + (bytes[24] | (bytes[25] << 8) | (bytes[26] << 16));
    const height = 1 + (bytes[27] | (bytes[28] << 8) | (bytes[29] << 16));
    return width >= 1 && height >= 1;
  }

  return false;
}

function detectImageFormat(bytes: Uint8Array): { mime: 'image/png' | 'image/jpeg' | 'image/webp'; ext: 'png' | 'jpg' | 'webp' } | null {
  if (bytes.byteLength < 12) return null;

  // Reject PE (MZ), ELF, ZIP/JAR, PDF headers explicitly
  if (bytes[0] === 0x4d && bytes[1] === 0x5a) return null; // MZ
  if (bytes[0] === 0x7f && bytes[1] === 0x45 && bytes[2] === 0x4c && bytes[3] === 0x46) return null; // ELF
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) return null; // PK/ZIP
  if (bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46) return null; // %PDF

  // Structural binary validation runs BEFORE text-markup scan so valid PNG/JPEG/WebP
  // images carrying legitimate EXIF/XMP `<?xml` metadata chunks are never falsely rejected.
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (isValidPng(bytes)) {
    return { mime: 'image/png', ext: 'png' };
  }

  // JPEG: FF D8 FF
  if (isValidJpeg(bytes)) {
    return { mime: 'image/jpeg', ext: 'jpg' };
  }

  // WebP: RIFF....WEBP
  if (isValidWebp(bytes)) {
    return { mime: 'image/webp', ext: 'webp' };
  }

  // Explicitly reject non-image markup/scripts (SVG, XML, HTML, scripts, shebang)
  if (hasTextMarkupHeader(bytes)) return null;

  return null;
}

function normalizeDeclaredMime(raw: string): string {
  const lower = raw.split(';')[0].trim().toLowerCase();
  if (lower === 'image/jpg' || lower === 'image/pjpeg') return 'image/jpeg';
  if (lower === 'image/x-png') return 'image/png';
  return lower;
}

Deno.serve(async (req: Request) => {
  const { headers: cors, originAllowed } = buildCorsHeaders(req);

  if (req.method === 'OPTIONS') {
    if (!originAllowed) {
      return jsonResponse({ error: 'مصدر الطلب غير مسموح به.' }, 403, cors);
    }
    return new Response(null, { status: 204, headers: cors });
  }
  if (!originAllowed) {
    return jsonResponse({ error: 'مصدر الطلب غير مسموح به.' }, 403, cors);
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
