import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildBeneficiaryMatchKey,
  buildDonationMatchKey,
  buildExpenseMatchKey,
  isSummarySpreadsheetRow,
  neutralizeExcelCell,
  normalizeArabicMatchKey,
  normalizeHistoricalDeliveryStatus,
  parseExcelDate,
  parseExcelMoney2,
} from '../../src/features/excel/sanitize.ts';

const ROOT = process.cwd();
const INC5_SQL = fs.readFileSync(
  path.join(ROOT, 'supabase/migrations/20261225000200_inc5_reports_imports.sql'),
  'utf8'
);

describe('Increment 05 — Excel Formula-Injection Neutralization & OQ-34 Normalization', () => {
  it('neutralizes untrusted spreadsheet cells starting with =, +, -, @, tab, or CR', () => {
    assert.equal(neutralizeExcelCell('=SUM(A1:A10)'), "'=SUM(A1:A10)");
    assert.equal(neutralizeExcelCell('+201012345678'), "'+201012345678");
    assert.equal(neutralizeExcelCell('-100'), "'-100");
    assert.equal(neutralizeExcelCell('@cmd'), "'@cmd");
    assert.equal(neutralizeExcelCell('\tformula'), "'\tformula");
    assert.equal(neutralizeExcelCell('\rformula'), "'\rformula");
    assert.equal(neutralizeExcelCell('أحمد محمد علي'), 'أحمد محمد علي');
    assert.equal(neutralizeExcelCell(null), '');
  });

  it('normalizes Arabic text, digits, dates, and money values accurately', () => {
    assert.equal(normalizeArabicMatchKey('أحمـد إبراهِيم على'), 'احمد ابراهيم علي');
    assert.equal(normalizeArabicMatchKey('جمعية خيرية'), 'جمعيه خيريه');
    assert.equal(parseExcelMoney2('١٬٥٠٠٫٧٥ ج.م'), '1500.75');
    assert.equal(parseExcelMoney2('EGP 250.005'), '250.01');
    assert.equal(parseExcelDate('2026-03-01'), '2026-03-01');
    assert.equal(parseExcelDate('05/03/2026'), '2026-03-05');
    assert.equal(parseExcelDate('١٠/٠٣/٢٠٢٦'), '2026-03-10');
  });

  it('excludes summary/subtotal/total rows and preserves blank historical status as غير محدد', () => {
    assert.equal(isSummarySpreadsheetRow(['الإجمالي', 15000]), true);
    assert.equal(isSummarySpreadsheetRow(['المجموع الكلي', '5000']), true);
    assert.equal(isSummarySpreadsheetRow(['Total', 120]), true);
    assert.equal(isSummarySpreadsheetRow(['Subtotal', 80]), true);
    assert.equal(isSummarySpreadsheetRow(['أحمد علي', '500']), false);

    assert.equal(normalizeHistoricalDeliveryStatus(''), 'غير محدد');
    assert.equal(normalizeHistoricalDeliveryStatus('   '), 'غير محدد');
    assert.equal(normalizeHistoricalDeliveryStatus(null), 'غير محدد');
    assert.equal(normalizeHistoricalDeliveryStatus('تم التسليم'), 'تم التسليم');
  });

  it('builds stable composite duplicate match keys', () => {
    const k1 = buildDonationMatchKey({ date: '2026-03-01', amountOrQty: '500.00', donorOrItem: 'أحمد' });
    const k2 = buildDonationMatchKey({ date: '2026-03-01', amountOrQty: '500.00', donorOrItem: 'احمد' });
    assert.equal(k1, k2);

    const e1 = buildExpenseMatchKey({ date: '2026-03-02', totalEgp: '1000.00', description: 'شراء أرز' });
    const e2 = buildExpenseMatchKey({ date: '2026-03-02', totalEgp: '1000.00', description: 'شراء ارز' });
    assert.equal(e1, e2);

    assert.equal(
      buildBeneficiaryMatchKey({ fullName: 'سارة', nationalId: '٢٩٩٠١٠١١٢٣٤٥٦٧' }),
      'ben|nid|29901011234567'
    );
  });
});

describe('Increment 05 — SQL Security, RLS & DEC-052 Compliance Invariants', () => {
  it('wraps migration in BEGIN/COMMIT with balanced $$ and zero anon execute grants', () => {
    assert.match(INC5_SQL, /\nbegin;\s*\n/i);
    assert.match(INC5_SQL.trimEnd(), /commit;$/i);
    assert.equal((INC5_SQL.match(/\$\$/g) ?? []).length % 2, 0);

    for (const table of ['import_batches', 'import_staged_rows']) {
      assert.ok(INC5_SQL.includes(`alter table public.${table} enable row level security;`));
      assert.ok(INC5_SQL.includes(`revoke all on table public.${table} from public, anon, authenticated;`));
    }

    for (const fn of [
      'public.can_export_pii(uuid)',
      'public.get_campaign_dashboard_stats(uuid)',
      'public.get_campaign_reports_data(uuid, date, date, uuid, text)',
      'public.get_beneficiaries_pii_export(uuid)',
      'public.stage_import_batch(',
      'public.commit_import_batch(uuid, jsonb)',
      'public.cancel_import_batch(uuid)',
      'public.list_import_batches(uuid)',
      'public.get_import_batch_rows(uuid)',
    ]) {
      assert.ok(INC5_SQL.includes(`revoke all on function ${fn}`), `Missing revoke on ${fn}`);
      assert.ok(INC5_SQL.includes(`grant execute on function ${fn}`), `Missing grant on ${fn}`);
    }
  });

  it('enforces repeat-file hash guard, DEC-052 initial custody on import, and zero ID images in exports', () => {
    assert.ok(INC5_SQL.includes('idx_import_batches_confirmed_hash_unique'));
    assert.ok(INC5_SQL.includes("p_custodian_kind => 'member'::public.custodian_kind"));
    assert.ok(INC5_SQL.includes('p_custodian_user_id => v_collector'));
    assert.ok(INC5_SQL.includes("'id_images_included', false"));
    assert.ok(INC5_SQL.includes('public.mask_national_id(b.national_id_normalized)'));
    assert.ok(INC5_SQL.includes('public.has_campaign_grant(p_campaign_id, \'treasury_custodian\')'));
  });

  it('avoids legacy npm xlsx package and deprecated Arabic terminology across Inc 05 modules', () => {
    const pkg = fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8');
    assert.equal(/"xlsx"\s*:/.test(pkg), false, 'Must not depend on legacy npm xlsx@0.18.5');
    assert.ok(pkg.includes('"read-excel-file"'));
    assert.ok(pkg.includes('"write-excel-file"'));

    for (const rel of [
      'src/HomeInc1.tsx',
      'src/features/reports/ReportsPage.tsx',
      'src/features/admin/ExcelImport.tsx',
      'src/features/excel/exportExcel.ts',
    ]) {
      const code = fs.readFileSync(path.join(ROOT, rel), 'utf8');
      for (const bad of ['تقسيم مشترك', 'مستحق التعويض', 'مبلغ التعويض', 'التعويض', 'تعويضات']) {
        assert.equal(code.includes(bad), false, `Deprecated term ${bad} found in ${rel}`);
      }
      assert.equal(/جمعية خيرية مسجلة|registered charity/i.test(code), false);
    }
  });
});
