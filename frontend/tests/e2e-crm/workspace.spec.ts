import { expect, test, type Page } from '@playwright/test';

const userId = '11111111-1111-4111-8111-111111111111';
const clientId = '22222222-2222-4222-8222-222222222222';
const dealId = '33333333-3333-4333-8333-333333333333';
const fullPermissions = [
  'clients.view', 'clients.view_sensitive', 'clients.view_all', 'clients.assign', 'clients.manage',
  'clients.view_financial', 'clients.create', 'clients.edit', 'clients.manage_deals', 'clients.view_analytics',
];
const scopedPermissions = ['clients.view', 'clients.view_sensitive', 'clients.view_assigned', 'clients.create', 'clients.edit'];

async function seedPortal(page: Page, permissions: string[], lang: 'ar' | 'en') {
  const timestamp = '2026-12-10T10:00:00Z';
  const client = {
    id: clientId, name: 'Fixture customer', company: 'Fixture shop', phone: '', email: 'fixture@example.test',
    source: 'manual', stage: 'lead', tags: [], service: '', notes: '', website: '', address: '',
    owner_id: userId, next_follow_up: null, priority: 'normal', archived_at: null, created_at: timestamp, updated_at: timestamp,
  };
  const deal = {
    id: dealId, client_id: clientId, title: 'Fixture deal', service: '', stage: 'lead', value: 12000,
    probability: 10, expected_close: null, owner_id: userId, notes: '', lost_reason: '', created_at: timestamp, updated_at: timestamp,
  };
  const task = {
    id: '44444444-4444-4444-8444-444444444444', client_id: clientId, title: 'Fixture reminder', due_date: '2026-12-21',
    status: 'open', priority: 'normal', assignee_id: userId, created_at: timestamp, notes: '', deal_id: null,
  };
  const stages = [
    ['lead', 'فرصة جديدة', 'New', 10],
    ['contacted', 'تم التواصل', 'Contacted', 20],
    ['qualified', 'تأهيل', 'Qualified', 30],
    ['meeting', 'اجتماع مجدول', 'Meeting scheduled', 40],
    ['proposal', 'عرض سعر', 'Proposal sent', 50],
    ['negotiation', 'تفاوض', 'Negotiation', 75],
    ['won', 'تم الفوز', 'Won', 100],
    ['lost', 'خسارة', 'Lost', 0],
    ['unqualified', 'غير مؤهل', 'Unqualified', 0],
  ] as const;
  const leadRequests: unknown[] = [];
  const dealRequests: unknown[] = [];
  const clientRequests: unknown[] = [];
  const bulkRequests: unknown[] = [];
  let scored = false;
  await page.addInitScript(({ userId, lang }) => {
    const user = { id: userId, email: 'fixture@example.test', role: 'authenticated', aud: 'authenticated', app_metadata: {}, user_metadata: {} };
    localStorage.setItem('awexen-lang', lang);
    localStorage.setItem('awexen.admin.unlock.v1', JSON.stringify({ userId, unlockedAt: Date.now() }));
    localStorage.setItem('awexen-optional-consent', JSON.stringify({ version: 1, accepted: false, savedAt: Date.now(), expiresAt: Date.now() + 10_000 }));
    localStorage.setItem('sb-crm-fixture-auth-token', JSON.stringify({
      access_token: 'fixture-token', refresh_token: 'fixture-refresh', expires_at: Math.floor(Date.now() / 1000) + 3600, user,
    }));
  }, { userId, lang });

  await page.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1'
    ? route.continue() : route.abort());
  await page.route('https://crm-fixture.supabase.co/**', async route => {
    const request = route.request();
    const url = new URL(request.url());
    const key = url.pathname.split('/').at(-1);
    const body = request.postDataJSON();
    let json: unknown;
    if (key === 'profiles') json = [{ role: 'admin' }];
    else if (key === 'has_awexen_role' || key === 'awexen_has_any_dashboard_access') json = true;
    else if (key === 'awexen_dashboard_permissions') json = permissions;
    else if (key === 'awexen_crm_assignment_members') json = [{ user_id: userId, full_name: 'Fixture staff' }];
    else if (key === 'awexen_crm_bulk_clients') {
      bulkRequests.push(body);
      json = 1;
    }
    else if (key === 'awexen_crm_client_directory') json = [client];
    else if (key === 'crm_pipeline_stages') json = stages.map(([key,label_ar,label_en,default_probability], position) => ({ key, label_ar, label_en, default_probability, position: position + 1 }));
    else if (key === 'crm_tasks') json = [task];
    else if (key === 'awexen_crm_save_lead') {
      leadRequests.push(body);
      scored = true;
      client.stage = 'qualified';
      json = { client_id: clientId };
    } else if (key === 'crm_lead_profiles') {
      json = scored ? [{
        client_id: clientId, budget_egp: 26000, business_status: 'trading', monthly_orders: 501, implementation_timeline: 'immediate',
        qualification_state: 'qualified', qualification_reason: '', score: 100, classification: 'hot',
        scoring_version: 'fixture', breakdown: { budget: 40, business: 25, orders: 20, timeline: 15 },
      }] : [];
    } else if (key === 'crm_deals' && request.method() === 'PATCH') {
      dealRequests.push(body);
      Object.assign(deal, body);
      json = { id: dealId };
    } else if (key === 'crm_deals') json = permissions.includes('clients.view_financial') ? [deal] : [];
    else if (key === 'clients' && request.method() === 'POST') {
      clientRequests.push(body);
      json = { id: '55555555-5555-4555-8555-555555555555' };
    } else json = [];
    await route.fulfill({ json, headers: { 'access-control-allow-origin': '*' } });
  });
  await page.goto('/awexen?section=clients', { waitUntil: 'domcontentloaded' });
  return { leadRequests, dealRequests, clientRequests, bulkRequests };
}

test('CRM lead scoring, customer creation and pipeline transitions work through the staff route', async ({ page }) => {
  const { leadRequests, dealRequests, clientRequests } = await seedPortal(page, fullPermissions, 'en');
  await page.getByRole('button', { name: 'Leads', exact: true }).click();
  await page.getByRole('button', { name: 'Fixture customer Fixture shop', exact: true }).click();
  await page.getByRole('button', { name: 'Qualification', exact: true }).click();
  await page.getByLabel('Budget in EGP').fill('26000');
  await page.getByLabel('Business status').selectOption('trading');
  await page.getByLabel('Monthly orders').fill('501');
  await page.getByLabel('Implementation timeline').selectOption('immediate');
  await page.getByLabel('Qualification decision').selectOption('qualified');
  await page.getByRole('button', { name: 'Save qualification and score' }).click();
  await expect(page.getByText('100/100 · Hot')).toBeVisible();
  expect(leadRequests).toEqual([{ target_client: clientId, budget: 26000, business: 'trading', orders: 501, timeline: 'immediate', state: 'qualified', reason: '' }]);

  await page.getByRole('button', { name: 'العودة إلى CRM' }).click();
  await page.getByRole('button', { name: 'عميل جديد', exact: true }).click();
  await page.getByLabel('اسم العميل').fill('New fixture customer');
  await page.getByRole('button', { name: 'حفظ', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(clientRequests).toHaveLength(1);

  await page.getByRole('button', { name: 'Pipeline', exact: true }).click();
  await page.getByLabel('مرحلة الصفقة').selectOption('meeting');
  await expect(page.getByLabel('مرحلة الصفقة')).toHaveValue('meeting');
  await page.getByLabel('مرحلة الصفقة').selectOption('lost');
  await page.getByRole('dialog').getByLabel('سبب الخسارة أو عدم التأهيل').fill('Fixture decision');
  await page.getByRole('button', { name: 'حفظ', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(dealRequests[0]).toMatchObject({ stage: 'meeting', probability: 40 });
  expect(dealRequests[1]).toMatchObject({ stage: 'lost', probability: 0, lost_reason: 'Fixture decision' });
});

test('lead filters can be restored and selected clients use the authorized bulk RPC', async ({ page }) => {
  const { bulkRequests } = await seedPortal(page, fullPermissions, 'en');
  await page.getByRole('button', { name: 'Leads', exact: true }).click();
  const source = page.getByRole('combobox', { name: 'Filter by source' });
  await source.selectOption('manual');
  await page.getByRole('button', { name: 'Save filters', exact: true }).click();
  await source.selectOption('');
  await page.getByRole('button', { name: 'Apply saved filters', exact: true }).click();
  await expect(source).toHaveValue('manual');

  await page.getByRole('checkbox', { name: 'Select Fixture customer' }).check();
  await page.getByRole('combobox', { name: 'Bulk assignee' }).selectOption(userId);
  await page.getByRole('button', { name: 'Assign selected', exact: true }).click();
  await expect(page.getByRole('checkbox', { name: 'Select Fixture customer' })).not.toBeChecked();
  expect(bulkRequests).toEqual([{ targets: [clientId], operation: 'assign', assignee: userId }]);
});

test('assigned-only mobile CRM shows scoped workflows and hides report and assignment controls', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 750 });
  await seedPortal(page, scopedPermissions, 'ar');
  await page.getByRole('button', { name: 'العملاء المحتملون', exact: true }).click();
  await expect(page.getByRole('button', { name: 'التقارير', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'خط المبيعات', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Fixture customer Fixture shop', exact: true }).click();
  await page.getByRole('button', { name: 'تعديل الملف' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.getByLabel('الموظف المسؤول')).toHaveCount(0);
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
});
