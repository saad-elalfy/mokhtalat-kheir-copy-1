import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  BRANDING_MAX_LOGO_BYTES,
  DEFAULT_APP_BRANDING,
  buildBrandingExportPrefix,
  isSafeLogoUrl,
  mergePublicBranding,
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

describe('Pre-Launch Enhancement 01 — Branding Defaults, Validation & Safe URL Guards', () => {
  it('defines required default application branding values', () => {
    assert.equal(DEFAULT_APP_BRANDING.arabic_name, 'خير المختلط');
    assert.equal(DEFAULT_APP_BRANDING.english_name, 'Mokhtalat Kheir');
    assert.equal(DEFAULT_APP_BRANDING.tagline, 'خيرنا في لمّتنا');
    assert.equal(DEFAULT_APP_BRANDING.logo_url, null);
    assert.equal(BRANDING_MAX_LOGO_BYTES, 2 * 1024 * 1024);
  });

  it('accepts valid PNG, JPG, and WebP logos within 2 MB and rejects SVG/executables/oversize', () => {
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
});
