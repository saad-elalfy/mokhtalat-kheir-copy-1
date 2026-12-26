import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  BRANDING_MAX_LOGO_BYTES,
  DEFAULT_APP_BRANDING,
  buildBrandingExportPrefix,
  detectBrandingImageFormat,
  isSafeLogoUrl,
  mapBrandingUploadErrorAr,
  mergePublicBranding,
  normalizeBrandingMime,
  validateBrandingLogoFile,
  validateBrandingTextInput,
} from '../../src/lib/branding.ts';

const ROOT = process.cwd();
const BRANDING_SQL = fs.readFileSync(
  path.join(ROOT, 'supabase/migrations/20261225000300_prelaunch_app_branding.sql'),
  'utf8'
);
const BRANDING_FN = fs.readFileSync(
  path.join(ROOT, 'supabase/functions/manage-branding-logo/index.ts'),
  'utf8'
);

// Helper builders for authentic binary image fixtures
function uint32BE(n: number): number[] {
  return [(n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff];
}
function uint32LE(n: number): number[] {
  return [n & 0xff, (n >>> 8) & 0xff, (n >>> 16) & 0xff, (n >>> 24) & 0xff];
}
function asciiBytes(str: string): number[] {
  return Array.from(str, (ch) => ch.charCodeAt(0) & 0xff);
}
function pngChunk(type: string, data: number[]): number[] {
  return [...uint32BE(data.length), ...asciiBytes(type), ...data, 0, 0, 0, 0];
}
function makePng(opts?: { colorType?: number; withXmp?: boolean; omitIend?: boolean; trailing?: number[] }): Uint8Array {
  const colorType = opts?.colorType ?? 6; // RGBA transparent PNG default
  const ihdr = [
    ...uint32BE(64), // width
    ...uint32BE(64), // height
    8, // bit depth
    colorType,
    0, // compression
    0, // filter
    0, // interlace
  ];
  const chunks: number[] = [
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    ...pngChunk('IHDR', ihdr),
  ];
  if (opts?.withXmp) {
    // Simulates Adobe Photoshop / Illustrator / Canva / Figma XMP chunk containing `<?xml` inside first 512 bytes
    const xmp = 'XML:com.adobe.xmp\0\0\0\0\0<?xpacket begin=""?><?xml version="1.0"?><x:xmpmeta/>';
    chunks.push(...pngChunk('iTXt', asciiBytes(xmp)));
  }
  chunks.push(...pngChunk('IDAT', [0x78, 0x9c, 0x63, 0x00, 0x00, 0x00, 0x02, 0x00, 0x01]));
  if (!opts?.omitIend) {
    chunks.push(...pngChunk('IEND', []));
  }
  if (opts?.trailing) {
    chunks.push(...opts.trailing);
  }
  return new Uint8Array(chunks);
}

function makeJpeg(opts?: { withXmp?: boolean; omitSof?: boolean }): Uint8Array {
  const bytes: number[] = [0xff, 0xd8]; // SOI
  if (opts?.withXmp) {
    const xmp = 'http://ns.adobe.com/xap/1.0/\0<?xml version="1.0"?><x:xmpmeta/>';
    const xmpBytes = asciiBytes(xmp);
    const len = xmpBytes.length + 2;
    bytes.push(0xff, 0xe1, (len >> 8) & 0xff, len & 0xff, ...xmpBytes);
  } else {
    bytes.push(0xff, 0xe0, 0x00, 0x10, ...asciiBytes('JFIF\0'), 1, 1, 0, 0, 1, 0, 1, 0, 0);
  }
  if (!opts?.omitSof) {
    // SOF0: length=11, precision=8, height=64, width=64, components=1
    bytes.push(0xff, 0xc0, 0x00, 0x0b, 0x08, 0x00, 0x40, 0x00, 0x40, 0x01, 0x01, 0x11, 0x00);
  }
  // SOS: length=8 + minimal entropy bytes
  bytes.push(0xff, 0xda, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00, 0x3f, 0x00, 0xaa, 0xbb, 0xff, 0xd9);
  return new Uint8Array(bytes);
}

function makeWebpVP8X(): Uint8Array {
  // RIFF + size(22) + WEBP + VP8X + size(10) + flags(4) + width-1(3) + height-1(3)
  return new Uint8Array([
    ...asciiBytes('RIFF'),
    ...uint32LE(22),
    ...asciiBytes('WEBP'),
    ...asciiBytes('VP8X'),
    ...uint32LE(10),
    0x10, 0x00, 0x00, 0x00, // alpha flag set
    0x3f, 0x00, 0x00, // width = 64
    0x3f, 0x00, 0x00, // height = 64
  ]);
}

function makeWebpVP8L(): Uint8Array {
  // Signature 0x2f + 14-bit (width-1=63) + 14-bit (height-1=63)
  return new Uint8Array([
    ...asciiBytes('RIFF'),
    ...uint32LE(20),
    ...asciiBytes('WEBP'),
    ...asciiBytes('VP8L'),
    ...uint32LE(5),
    0x2f, 0x3f, 0xc0, 0x0f, 0x00,
    0x00, 0x00, 0x00,
  ]);
}

function makeWebpVP8(): Uint8Array {
  return new Uint8Array([
    ...asciiBytes('RIFF'),
    ...uint32LE(22),
    ...asciiBytes('WEBP'),
    ...asciiBytes('VP8 '),
    ...uint32LE(10),
    0x00, 0x00, 0x00, // frame tag
    0x9d, 0x01, 0x2a, // keyframe sync code
    0x40, 0x00, // width = 64
    0x40, 0x00, // height = 64
  ]);
}

describe('Pre-Launch Enhancement 01 — Branding Defaults, Validation & Safe URL Guards', () => {
  it('defines required default application branding values', () => {
    assert.equal(DEFAULT_APP_BRANDING.arabic_name, 'خير المختلط');
    assert.equal(DEFAULT_APP_BRANDING.english_name, 'Mokhtalat Kheir');
    assert.equal(DEFAULT_APP_BRANDING.tagline, 'خيرنا في لمّتنا');
    assert.equal(DEFAULT_APP_BRANDING.logo_url, null);
    assert.equal(BRANDING_MAX_LOGO_BYTES, 2 * 1024 * 1024);
  });

  it('normalizes MIME aliases and accepts valid PNG, JPG, and WebP logos within 2 MB', () => {
    assert.equal(normalizeBrandingMime('image/jpg'), 'image/jpeg');
    assert.equal(normalizeBrandingMime('image/pjpeg'), 'image/jpeg');
    assert.equal(normalizeBrandingMime('image/x-png'), 'image/png');
    assert.equal(normalizeBrandingMime('image/png; charset=binary'), 'image/png');

    assert.deepEqual(
      validateBrandingLogoFile({ name: 'logo.png', type: 'image/png', size: 120_000 }),
      { ok: true }
    );
    assert.deepEqual(
      validateBrandingLogoFile({ name: 'logo.jpg', type: 'image/jpeg', size: 500_000 }),
      { ok: true }
    );
    assert.deepEqual(
      validateBrandingLogoFile({ name: 'logo.jpeg', type: 'image/jpg', size: 500_000 }),
      { ok: true }
    );
    assert.deepEqual(
      validateBrandingLogoFile({ name: 'logo.webp', type: 'image/webp', size: BRANDING_MAX_LOGO_BYTES }),
      { ok: true }
    );

    // Reject SVG in all forms
    assert.equal(
      validateBrandingLogoFile({ name: 'logo.svg', type: 'image/svg+xml', size: 1024 }).ok,
      false
    );
    assert.equal(
      validateBrandingLogoFile({ name: 'logo.svgz', type: 'image/png', size: 1024 }).ok,
      false
    );
    assert.equal(
      validateBrandingLogoFile({ name: 'fake.png', type: 'image/svg+xml', size: 1024 }).ok,
      false
    );

    // Reject oversize, empty, and non-allowed types
    assert.equal(
      validateBrandingLogoFile({ name: 'big.png', type: 'image/png', size: BRANDING_MAX_LOGO_BYTES + 1 }).ok,
      false
    );
    assert.equal(
      validateBrandingLogoFile({ name: 'empty.png', type: 'image/png', size: 0 }).ok,
      false
    );
    assert.equal(
      validateBrandingLogoFile({ name: 'malware.exe', type: 'application/octet-stream', size: 2048 }).ok,
      false
    );
    assert.equal(
      validateBrandingLogoFile({ name: 'anim.gif', type: 'image/gif', size: 2048 }).ok,
      false
    );
    assert.equal(
      validateBrandingLogoFile({ name: 'page.html', type: 'text/html', size: 2048 }).ok,
      false
    );
  });

  it('accepts authentic PNG (transparent & XMP metadata), JPEG (with XMP), and WebP while rejecting spoofed/corrupt files', () => {
    // Valid PNGs
    assert.deepEqual(detectBrandingImageFormat(makePng({ colorType: 2 })), { mime: 'image/png', ext: 'png' });
    assert.deepEqual(detectBrandingImageFormat(makePng({ colorType: 6 })), { mime: 'image/png', ext: 'png' });
    assert.deepEqual(
      detectBrandingImageFormat(makePng({ colorType: 6, withXmp: true })),
      { mime: 'image/png', ext: 'png' }
    );

    // Valid JPEGs
    assert.deepEqual(detectBrandingImageFormat(makeJpeg()), { mime: 'image/jpeg', ext: 'jpg' });
    assert.deepEqual(detectBrandingImageFormat(makeJpeg({ withXmp: true })), { mime: 'image/jpeg', ext: 'jpg' });

    // Valid WebPs (lossy VP8, lossless VP8L, extended VP8X with alpha)
    assert.deepEqual(detectBrandingImageFormat(makeWebpVP8()), { mime: 'image/webp', ext: 'webp' });
    assert.deepEqual(detectBrandingImageFormat(makeWebpVP8L()), { mime: 'image/webp', ext: 'webp' });
    assert.deepEqual(detectBrandingImageFormat(makeWebpVP8X()), { mime: 'image/webp', ext: 'webp' });

    // Reject corrupted / truncated / spoofed files
    assert.equal(detectBrandingImageFormat(makePng({ omitIend: true })), null);
    assert.equal(detectBrandingImageFormat(makePng({ trailing: asciiBytes('<script>alert(1)</script>') })), null);
    assert.equal(detectBrandingImageFormat(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...asciiBytes('<svg></svg>')])), null);
    assert.equal(detectBrandingImageFormat(makeJpeg({ omitSof: true })), null);
    assert.equal(detectBrandingImageFormat(new Uint8Array([0xff, 0xd8, 0xff, ...asciiBytes('<svg></svg>1234567890')])), null);
    assert.equal(detectBrandingImageFormat(new Uint8Array([...asciiBytes('RIFF'), ...uint32LE(20), ...asciiBytes('WEBPJUNK'), ...uint32LE(4), 0, 0, 0, 0, 0, 0, 0, 0])), null);

    // Reject SVG, XML, HTML, scripts, executables, PDF, ZIP
    assert.equal(detectBrandingImageFormat(new Uint8Array(asciiBytes('<svg xmlns="http://www.w3.org/2000/svg"></svg>'))), null);
    assert.equal(detectBrandingImageFormat(new Uint8Array(asciiBytes('<?xml version="1.0"?><svg></svg>'))), null);
    assert.equal(detectBrandingImageFormat(new Uint8Array(asciiBytes('<!doctype html><html><script></script></html>'))), null);
    assert.equal(detectBrandingImageFormat(new Uint8Array([0x4d, 0x5a, 0x90, 0x00, ...new Array(20).fill(0)])), null);
    assert.equal(detectBrandingImageFormat(new Uint8Array([0x7f, 0x45, 0x4c, 0x46, ...new Array(20).fill(0)])), null);
    assert.equal(detectBrandingImageFormat(new Uint8Array([0x50, 0x4b, 0x03, 0x04, ...new Array(20).fill(0)])), null);
    assert.equal(detectBrandingImageFormat(new Uint8Array([0x25, 0x50, 0x44, 0x46, ...new Array(20).fill(0)])), null);
  });

  it('maps network/CORS/timeout/HTTP errors to meaningful Arabic messages instead of raw Failed to fetch', () => {
    const fetchErr = mapBrandingUploadErrorAr(new TypeError('Failed to fetch'));
    assert.ok(/[\u0600-\u06FF]/.test(fetchErr));
    assert.doesNotMatch(fetchErr, /Failed to fetch/i);
    assert.match(fetchErr, /CORS/);

    const abortErr = mapBrandingUploadErrorAr(Object.assign(new Error('aborted'), { name: 'AbortError' }));
    assert.match(abortErr, /انتهت مهلة/);

    assert.match(mapBrandingUploadErrorAr(null, 401), /جلسة الدخول/);
    assert.match(mapBrandingUploadErrorAr(null, 403), /غير مصرح/);
    assert.match(mapBrandingUploadErrorAr(null, 404), /manage-branding-logo/);
    assert.match(mapBrandingUploadErrorAr(null, 413), /2 ميجابايت/);
    assert.match(mapBrandingUploadErrorAr(null, 415), /PNG|JPG|WebP/);
    assert.match(mapBrandingUploadErrorAr(null, 500), /الخادم/);
  });

  it('enforces safe HTTPS logo URLs and rejects javascript/data/http/svg URLs', () => {
    assert.equal(
      isSafeLogoUrl('https://example.supabase.co/storage/v1/object/public/app-branding/logos/123e4567-e89b-12d3-a456-426614174000.png'),
      true
    );
    assert.equal(isSafeLogoUrl('http://example.com/logo.png'), false);
    assert.equal(isSafeLogoUrl('javascript:alert(1)'), false);
    assert.equal(isSafeLogoUrl('data:image/svg+xml;base64,PHN2Zz4='), false);
    assert.equal(isSafeLogoUrl('https://example.com/logo.svg'), false);
    assert.equal(isSafeLogoUrl('blob:https://app.example/abc', false), false);
    assert.equal(isSafeLogoUrl('blob:https://app.example/abc', true), true);
  });

  it('validates Arabic/English names and optional tagline cleanly', () => {
    const okWithEmptyTagline = validateBrandingTextInput({
      arabicName: '  خير المختلط  ',
      englishName: '  Mokhtalat Kheir ',
      tagline: '   ',
    });
    assert.equal(okWithEmptyTagline.ok, true);
    if (okWithEmptyTagline.ok) {
      assert.equal(okWithEmptyTagline.data.arabic_name, 'خير المختلط');
      assert.equal(okWithEmptyTagline.data.english_name, 'Mokhtalat Kheir');
      assert.equal(okWithEmptyTagline.data.tagline, null);
    }

    assert.equal(
      validateBrandingTextInput({ arabicName: 'أ', englishName: 'MK', tagline: '' }).ok,
      false
    );
    assert.equal(
      validateBrandingTextInput({ arabicName: 'خير', englishName: 'A'.repeat(81), tagline: '' }).ok,
      false
    );
    assert.equal(
      validateBrandingTextInput({
        arabicName: 'خير المختلط',
        englishName: 'Mokhtalat Kheir',
        tagline: 'خ'.repeat(121),
      }).ok,
      false
    );
  });

  it('merges public branding safely and builds sanitized Excel filename prefixes', () => {
    const merged = mergePublicBranding({
      arabic_name: 'حملة الخير',
      english_name: 'Kheir App',
      tagline: null,
      logo_url: 'javascript:alert(1)',
    });
    assert.equal(merged.arabic_name, 'حملة الخير');
    assert.equal(merged.tagline, null);
    assert.equal(merged.logo_url, null);

    assert.equal(buildBrandingExportPrefix('خير المختلط'), 'خير_المختلط');
    assert.equal(buildBrandingExportPrefix('  '), 'خير_المختلط');
    assert.equal(buildBrandingExportPrefix('مبادرة/الخير:2026'), 'مبادرة_الخير_2026');
  });
});

describe('Pre-Launch Enhancement 01 — Migration & Edge Function Security Contracts', () => {
  it('enforces singleton table, column-scoped anon read, dedicated bucket, and zero anon RPC execute', () => {
    assert.match(BRANDING_SQL, /id smallint primary key default 1 check \(id = 1\)/i);
    assert.match(BRANDING_SQL, /alter table public\.app_branding_settings enable row level security/i);
    assert.match(
      BRANDING_SQL,
      /grant select \(arabic_name, english_name, tagline, logo_url, updated_at\)\s+on table public\.app_branding_settings to anon, authenticated/i
    );
    assert.doesNotMatch(
      BRANDING_SQL,
      /grant select on table public\.app_branding_settings to anon/i
    );

    // Dedicated branding bucket separate from beneficiary-ids and expense-receipts
    assert.match(BRANDING_SQL, /'app-branding'/);
    assert.match(BRANDING_SQL, /2097152/);
    assert.match(BRANDING_SQL, /array\['image\/png', 'image\/jpeg', 'image\/webp'\]/);
    assert.doesNotMatch(BRANDING_SQL, /create policy .* on storage\.objects/i);

    // System Admin guards & audit log events
    assert.match(BRANDING_SQL, /branding\.updated/);
    assert.match(BRANDING_SQL, /branding\.logo_updated/);
    assert.match(BRANDING_SQL, /branding\.logo_removed/);
    assert.match(BRANDING_SQL, /revoke all on function public\.get_app_branding_admin\(\) from public, anon/i);
    assert.match(BRANDING_SQL, /revoke all on function public\.update_app_branding\(text, text, text\) from public, anon/i);
    assert.match(BRANDING_SQL, /revoke all on function public\.set_app_branding_logo\(text, text, text, integer\) from public, anon/i);
    assert.match(BRANDING_SQL, /revoke all on function public\.remove_app_branding_logo\(\) from public, anon/i);
  });

  it('validates magic bytes, rejects SVG/executables, and locks CORS in manage-branding-logo', () => {
    assert.match(BRANDING_FN, /detectImageFormat/);
    assert.match(BRANDING_FN, /0x89[\s\S]*0x50[\s\S]*0x4e[\s\S]*0x47/); // PNG
    assert.match(BRANDING_FN, /0xff[\s\S]*0xd8[\s\S]*0xff/); // JPEG
    assert.match(BRANDING_FN, /0x52[\s\S]*0x49[\s\S]*0x46[\s\S]*0x46/); // WEBP RIFF
    assert.match(BRANDING_FN, /<svg/);
    assert.match(BRANDING_FN, /0x4d && bytes\[1\] === 0x5a/); // PE MZ
    assert.match(BRANDING_FN, /0x7f && bytes\[1\] === 0x45/); // ELF
    assert.match(BRANDING_FN, /get_app_branding_admin/);
    assert.match(BRANDING_FN, /set_app_branding_logo/);
    assert.match(BRANDING_FN, /remove_app_branding_logo/);
    assert.doesNotMatch(BRANDING_FN, /'Access-Control-Allow-Origin': '\*'/);
  });

  it('executes manage-branding-logo handler CORS preflight, comma-separated APP_ORIGIN, and unauth checks', async () => {
    const esbuild = await import('esbuild');
    const stripped = BRANDING_FN.replace(
      /import\s*\{\s*createClient\s*\}\s*from\s*['"][^'"]+['"];/,
      'const createClient = () => { throw new Error("unexpected createClient"); };'
    );
    const compiled = await esbuild.transform(stripped, { loader: 'ts', format: 'esm' });
    let capturedHandler: ((req: Request) => Promise<Response> | Response) | null = null;
    const mockEnv = new Map<string, string>([
      ['APP_ORIGIN', 'https://custom.example.org/, *'],
      ['SUPABASE_URL', 'https://example.supabase.co'],
      ['SUPABASE_ANON_KEY', 'anon-key'],
      ['SUPABASE_SERVICE_ROLE_KEY', 'srv-key'],
    ]);
    const mockDeno = {
      serve: (h: (req: Request) => Promise<Response> | Response) => {
        capturedHandler = h;
      },
      env: { get: (k: string) => mockEnv.get(k) },
    };
    new Function('Deno', compiled.code)(mockDeno);
    assert.ok(capturedHandler, 'handler should be registered via Deno.serve');
    const handler = capturedHandler as (req: Request) => Promise<Response> | Response;

    // Preview origin preflight -> 204 exact origin
    const previewRes = await handler(
      new Request('https://example.supabase.co/functions/v1/manage-branding-logo', {
        method: 'OPTIONS',
        headers: { Origin: 'https://ais-dev-zdij3lxdpdb36dvgn36p34-136308452491.europe-west2.run.app' },
      })
    );
    assert.equal(previewRes.status, 204);
    assert.equal(
      previewRes.headers.get('Access-Control-Allow-Origin'),
      'https://ais-dev-zdij3lxdpdb36dvgn36p34-136308452491.europe-west2.run.app'
    );

    // Published origin preflight -> 204 exact origin
    const publishedRes = await handler(
      new Request('https://example.supabase.co/functions/v1/manage-branding-logo', {
        method: 'OPTIONS',
        headers: { Origin: 'https://ais-pre-zdij3lxdpdb36dvgn36p34-136308452491.europe-west2.run.app' },
      })
    );
    assert.equal(publishedRes.status, 204);
    assert.equal(
      publishedRes.headers.get('Access-Control-Allow-Origin'),
      'https://ais-pre-zdij3lxdpdb36dvgn36p34-136308452491.europe-west2.run.app'
    );

    // Custom APP_ORIGIN (comma-separated, trailing slash stripped, wildcard `*` ignored)
    const customRes = await handler(
      new Request('https://example.supabase.co/functions/v1/manage-branding-logo', {
        method: 'OPTIONS',
        headers: { Origin: 'https://custom.example.org' },
      })
    );
    assert.equal(customRes.status, 204);
    assert.equal(customRes.headers.get('Access-Control-Allow-Origin'), 'https://custom.example.org');

    // Disallowed origin -> 403 and NO Access-Control-Allow-Origin
    const evilRes = await handler(
      new Request('https://example.supabase.co/functions/v1/manage-branding-logo', {
        method: 'OPTIONS',
        headers: { Origin: 'https://evil.example.com' },
      })
    );
    assert.equal(evilRes.status, 403);
    assert.equal(evilRes.headers.get('Access-Control-Allow-Origin'), null);

    // Unauthenticated POST from allowed origin -> 401
    const unauthRes = await handler(
      new Request('https://example.supabase.co/functions/v1/manage-branding-logo', {
        method: 'POST',
        headers: { Origin: 'https://ais-pre-zdij3lxdpdb36dvgn36p34-136308452491.europe-west2.run.app' },
      })
    );
    assert.equal(unauthRes.status, 401);
  });

  it('executes manage-branding-logo end-to-end POST validation with valid XMP PNG/JPEG/WebP and rejects SVG/corrupt/oversize', async () => {
    const esbuild = await import('esbuild');
    const uploadedPaths: string[] = [];
    const mockCreateClient = (_url: string, key: string) => {
      if (key === 'anon-key') {
        return {
          auth: { getUser: async () => ({ data: { user: { id: 'admin-1' } }, error: null }) },
          rpc: async (name: string, args?: Record<string, unknown>) => {
            if (name === 'get_app_branding_admin') return { data: [{}], error: null };
            if (name === 'set_app_branding_logo') {
              return {
                data: [
                  {
                    previous_storage_path: null,
                    arabic_name: 'خير المختلط',
                    english_name: 'Mokhtalat Kheir',
                    tagline: 'خيرنا في لمّتنا',
                    logo_url: args?.p_logo_url,
                    logo_mime_type: args?.p_mime_type,
                    logo_size_bytes: args?.p_size_bytes,
                    updated_at: '2026-12-26T00:00:00Z',
                  },
                ],
                error: null,
              };
            }
            return { data: null, error: { message: 'unexpected rpc' } };
          },
        };
      }
      return {
        storage: {
          from: () => ({
            upload: async (path: string) => {
              uploadedPaths.push(path);
              return { error: null };
            },
            getPublicUrl: (path: string) => ({
              data: { publicUrl: `https://example.supabase.co/storage/v1/object/public/app-branding/${path}` },
            }),
            remove: async () => ({ error: null }),
          }),
        },
      };
    };

    const stripped = BRANDING_FN.replace(
      /import\s*\{\s*createClient\s*\}\s*from\s*['"][^'"]+['"];/,
      'const createClient = __mockCreateClient;'
    );
    const compiled = await esbuild.transform(stripped, { loader: 'ts', format: 'esm' });
    let capturedHandler: ((req: Request) => Promise<Response> | Response) | null = null;
    const mockEnv = new Map<string, string>([
      ['SUPABASE_URL', 'https://example.supabase.co'],
      ['SUPABASE_ANON_KEY', 'anon-key'],
      ['SUPABASE_SERVICE_ROLE_KEY', 'srv-key'],
    ]);
    new Function('Deno', '__mockCreateClient', compiled.code)(
      {
        serve: (h: (req: Request) => Promise<Response> | Response) => {
          capturedHandler = h;
        },
        env: { get: (k: string) => mockEnv.get(k) },
      },
      mockCreateClient
    );
    const handler = capturedHandler as unknown as (req: Request) => Promise<Response> | Response;

    const upload = async (bytes: Uint8Array, name: string, type: string) => {
      const form = new FormData();
      const ab = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
      form.append('file', new File([ab], name, { type }));
      return handler(
        new Request('https://example.supabase.co/functions/v1/manage-branding-logo', {
          method: 'POST',
          headers: {
            Origin: 'https://ais-dev-zdij3lxdpdb36dvgn36p34-136308452491.europe-west2.run.app',
            Authorization: 'Bearer valid-token',
          },
          body: form,
        })
      );
    };

    const pngOk = await upload(makePng({ colorType: 6, withXmp: true }), 'logo.png', 'image/png');
    assert.equal(pngOk.status, 200);
    const pngJson = (await pngOk.json()) as { branding: { logo_url: string } };
    assert.match(pngJson.branding.logo_url, /\.png$/);

    const jpgOk = await upload(makeJpeg({ withXmp: true }), 'logo.jpg', 'image/jpeg');
    assert.equal(jpgOk.status, 200);

    const webpOk = await upload(makeWebpVP8X(), 'logo.webp', 'image/webp');
    assert.equal(webpOk.status, 200);

    assert.equal(uploadedPaths.length, 3);

    const svgBad = await upload(new Uint8Array(asciiBytes('<svg></svg>')), 'logo.svg', 'image/svg+xml');
    assert.equal(svgBad.status, 415);

    const spoofBad = await upload(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...asciiBytes('<svg></svg>')]), 'fake.png', 'image/png');
    assert.equal(spoofBad.status, 415);

    const mimeMismatch = await upload(makePng(), 'wrong.jpg', 'image/jpeg');
    assert.equal(mimeMismatch.status, 415);

    const bigBad = await upload(new Uint8Array(BRANDING_MAX_LOGO_BYTES + 1), 'big.png', 'image/png');
    assert.equal(bigBad.status, 413);
  });
});

