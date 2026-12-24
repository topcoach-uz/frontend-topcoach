// Browser smoke test for recommendation letters: real components, mocked API.
//
//   VITE_API_HOST='' node node_modules/.bin/vite --host 127.0.0.1 --port 5198 --strictPort
//   OUT=/path/to/screenshots NODE_PATH=/path/to/node_modules node tools/recommendations-qa/smoke.cjs
//
// Teacher page only, on the production build (the harness pages are dev-only):
//
//   VITE_API_HOST='' node node_modules/.bin/vite build
//   node node_modules/.bin/vite preview --host 127.0.0.1 --port 5199 --strictPort
//   PREVIEW=1 OUT=... NODE_PATH=... node tools/recommendations-qa/smoke.cjs
//
// Add PHONE=1 to either to run the same flows at phone width. Its screenshots go
// to OUT/phone, so both sets can be kept.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const {
  ORG, LETTER, STUDENT, NAMES, TOKEN, SUGGESTION, counselorApi, teacherApi, studentApi,
} = require('./mock-api.cjs');

const PREVIEW = process.env.PREVIEW === '1';
const PHONE = process.env.PHONE === '1';
const VIEWPORT = PHONE ? { width: 390, height: 844 } : { width: 1600, height: 1000 };
const BASE = `http://127.0.0.1:${PREVIEW ? 5199 : 5198}`;
const HARNESS = `${BASE}/tools/recommendations-qa/index.html`;
// No slash, like the emailed link: the server must answer with the private page
// itself, never the main app's index.html.
const TEACHER = `${BASE}/recommendation-letter#${TOKEN}`;
const OUT = process.env.OUT && (PHONE ? path.join(process.env.OUT, 'phone') : process.env.OUT);
// Failed loads are reported with their URL by the response listeners. The rest are
// development notices from existing app code: antd's message.success() and unopened
// modal forms, and RTK Query endpoints that two service files both declare.
const IGNORED_CONSOLE = new RegExp([
  '^Failed to load resource',
  'Static function can not consume context',
  'is not connected to any Form element',
  'override already-existing endpointName',
].join('|'));
// The harness mounts whole product pages, so other development warnings may come
// from code around the feature. Those are printed as notes; a warning that names
// a recommendations file or component still fails the run. This folder's own name
// is in every component stack, so it does not count.
const isOutsideNotice = (text) => /^Warning: /.test(text)
  && !/recommendation/i.test(text.replaceAll('recommendations-qa', ''));

// `crashed` rejects `grace` ms after a page error or a failed module, unless the
// page navigates first (Vite reloads itself after optimising dependencies).
async function openContext(browser, scenario, grace = 0) {
  const context = await browser.newContext({
    viewport: VIEWPORT, locale: 'en-GB', serviceWorkers: 'block',
  });
  const problems = [];
  const notes = new Set();
  const calls = [];
  const api = scenario.api();

  // Everything goes through here, so no request can reach Vite's /api proxy.
  await context.route('**/*', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.protocol === 'data:' || url.protocol === 'blob:') return route.continue();
    if (url.origin !== BASE || /^\/(socket\.io|uploads)(\/|$)/.test(url.pathname)) {
      problems.push(`Blocked request: ${request.method()} ${url.origin}${url.pathname}`);
      return route.abort('blockedbyclient');
    }
    if (!/^\/api(\/|$)/.test(url.pathname)) return route.continue();
    const raw = request.postData();
    const call = {
      method: request.method(),
      path: url.pathname.slice('/api'.length),
      body: raw ? JSON.parse(raw) : {},
      headers: request.headers(),
    };
    calls.push(call);
    const reply = api(call);
    if (!reply) problems.push(`Unmocked API call: ${call.method} ${call.path}`);
    const [status, json] = reply ?? [501, { message: 'Not mocked' }];
    return route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(json) });
  });

  const page = await context.newPage();
  let timer;
  let crash;
  const crashed = new Promise((_, reject) => {
    crash = (reason) => {
      clearTimeout(timer);
      timer = setTimeout(() => reject(new Error(`Page crashed: ${reason}`)), grace);
    };
  });
  crashed.catch(() => {}); // Handled where it is raced; never an unhandled rejection.
  page.on('request', (request) => {
    if (request.isNavigationRequest()) clearTimeout(timer);
  });
  page.on('close', () => clearTimeout(timer));
  page.on('pageerror', (error) => {
    problems.push(`Page error: ${error.message}`);
    crash(error.message);
  });
  page.on('console', (message) => {
    const text = message.text();
    if (message.type() !== 'error' || IGNORED_CONSOLE.test(text)) return;
    if (isOutsideNotice(text)) notes.add(text.split('\n')[0]);
    else problems.push(`Console error: ${text}`);
  });
  page.on('response', (response) => {
    if (response.status() < 400) return;
    const result = `${response.status()} ${new URL(response.url()).pathname}`;
    if (scenario.expected?.includes(result)) return;
    problems.push(`HTTP ${result}`);
    if (response.status() >= 500) crash(`HTTP ${result}`);
  });
  page.on('requestfailed', (request) => {
    const reason = request.failure()?.errorText ?? '';
    if (!/ERR_ABORTED|ERR_BLOCKED_BY_CLIENT/.test(reason)) {
      problems.push(`Request failed: ${new URL(request.url()).pathname} ${reason}`);
    }
  });
  return { context, page, problems, notes, calls, crashed };
}

// Screenshots show one screen, so they stay readable in a preview.
//   show: scroll just enough to bring this element between the sticky bars
//   top:  scroll this element to just under the site header
//   full: the whole page, unless it is very tall
async function shot(page, name, { show, top, full = false } = {}) {
  await page.waitForTimeout(400); // Let modal and backdrop transitions finish.
  const target = top ?? show;
  if (target) {
    await target.evaluate((element, toTop) => {
      const first = 96;
      const last = window.innerHeight - 96;
      const box = element.getBoundingClientRect();
      let by = 0;
      if (toTop || box.top < first) by = box.top - first;
      else if (box.bottom > last) by = Math.min(box.bottom - last, box.top - first);
      window.scrollBy({ top: by, behavior: 'instant' });
    }, Boolean(top));
    await page.waitForTimeout(100);
  }
  const height = full ? await page.evaluate(() => document.documentElement.scrollHeight) : 0;
  await page.screenshot({
    path: path.join(OUT, `${name}.png`),
    fullPage: full && height <= VIEWPORT.height * 2,
    animations: 'disabled',
    // Hiding the caret injects an inline style, which the build's CSP may report.
    caret: PREVIEW ? 'initial' : 'hide',
  });
}

const visible = (locator, timeout = 15_000) => locator.waitFor({ state: 'visible', timeout });

async function eventually(read, message) {
  const deadline = Date.now() + 15_000;
  while (Date.now() < deadline) {
    const value = await read();
    if (value) return value;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(message);
}

const counselor = {
  name: 'counselor',
  url: `${HARNESS}?view=counselor&student=${STUDENT}`,
  api: counselorApi,
  ready: (page) => page.getByRole('region', { name: 'Recommendation requests' })
    .getByRole('button', { name: new RegExp(NAMES.teacher) }),
  async run({ page, calls }) {
    const review = page.getByRole('region', { name: 'Recommendation letter review' });
    const tabs = page.getByRole('navigation', { name: 'Student details' });
    const button = (name) => review.getByRole('button', { name, exact: true });
    const text = (value) => review.getByText(value, { exact: true });
    const comment = 'Clear examples. Ready to send.';

    // The real console: Students in the sidebar, Essays on the student's profile.
    await visible(page.getByRole('heading', { name: NAMES.student, exact: true }));
    await visible(page.getByText('The garden that taught me to count', { exact: true }));
    if (!PHONE) {
      await visible(page.locator('.counselor-console-nav-item--active', { hasText: 'Students' }));
      assert.equal(await tabs.locator('[aria-current="page"]').innerText(), 'Essays');
    }
    await shot(page, 'counselor-0-essays', { top: tabs });

    await counselor.ready(page).click();
    await visible(review.getByRole('heading', { name: NAMES.teacher, exact: true }));
    await visible(text('Ready for review'));
    await shot(page, 'counselor-1-review', { top: tabs });

    const answer = review.getByRole('button', { name: /I plan to study applied mathematics/ });
    await answer.click();
    assert.equal(await answer.getAttribute('aria-pressed'), 'true');
    const note = review.getByLabel('Comment on “Goals”', { exact: true });
    await note.fill('Name the part of applied mathematics you want to work on.');
    await visible(text('Feedback added'));
    await shot(page, 'counselor-1b-answer-feedback', { show: note });
    // Only the general comment below is sent.
    await note.fill('');
    await button('Back to answer').click();

    await review.getByLabel('General feedback', { exact: true }).fill(comment);
    await button('Approve').click();
    await visible(review.getByText(/Nothing is sent to the teacher yet/));
    assert.equal(calls.filter((call) => call.method === 'POST').length, 0, 'Approve must ask first');
    await button('Confirm').click();
    await visible(text('Approved · Not sent'));
    await shot(page, 'counselor-2-approved', { show: button('Send to teacher') });

    await button('Send to teacher').click();
    await visible(review.getByText(`Email ${NAMES.teacher} at elena.morris@example.test`));
    await shot(page, 'counselor-3-confirm-send', { show: button('Send email') });
    await button('Send email').click();
    await visible(text('With teacher'));
    await visible(text(`Request sent to ${NAMES.teacher}.`));
    await shot(page, 'counselor-4-sent', { show: text(`Request sent to ${NAMES.teacher}.`) });

    const base = `/org/${ORG}/recommendations/${LETTER}`;
    assert.deepEqual(
      calls.filter((call) => call.method === 'POST').map((call) => [call.path, call.body]),
      [
        [`${base}/approve`, { version: 1, feedback: [{ field: 'general', comment, suggestion: '' }] }],
        [`${base}/send`, { version: 2 }],
      ],
    );
  },
};

const teacher = {
  name: 'teacher',
  url: TEACHER,
  api: teacherApi,
  expected: ['410 /api/recommendation-invitations/open'],
  ready: (page) => page.locator('#letter'),
  async run({ page, calls }) {
    const text = `${NAMES.student} is a careful and curious mathematician.\n\nI recommend them warmly.`;
    const letter = page.locator('#letter');
    const sent = (action) => calls.filter((call) => call.path.endsWith(`/${action}`));
    const reopen = async (url = TEACHER) => {
      await page.goto('about:blank');
      const headers = (await page.goto(url)).headers();
      assert.equal(headers['cache-control'], 'no-store');
      assert.equal(headers['referrer-policy'], 'no-referrer');
    };
    assert.equal(await page.evaluate(() => window.location.hash), '', 'Token must leave the address bar');
    assert.equal(
      await page.evaluate(() => window.location.pathname), '/recommendation-letter',
      'The emailed URL must serve the private page without a redirect',
    );
    await shot(page, 'teacher-1-open', { full: true });

    await letter.fill(text);
    await eventually(() => sent('save').length > 0, 'Autosave did not run');
    await visible(page.locator('.save-state.saved'));
    assert.deepEqual(sent('save').map((call) => call.body), [{ token: TOKEN, version: 1, text }]);
    await shot(page, 'teacher-2-autosaved', { full: true });

    await reopen();
    await visible(letter);
    assert.equal(await letter.inputValue(), text, 'Autosaved text must survive reopening the link');

    await page.getByRole('button', { name: 'Review and submit', exact: true }).click();
    const submit = page.getByRole('button', { name: 'Submit final letter', exact: true });
    await visible(submit);
    assert.equal(await submit.isDisabled(), true, 'Submit must wait for the confirmation');
    await page.getByRole('checkbox').check();
    await shot(page, 'teacher-3-review', { full: true });
    await submit.click();
    await visible(page.getByRole('heading', { name: 'Thank you. Your letter is submitted.' }));
    assert.deepEqual(sent('submit').map((call) => call.body), [
      { token: TOKEN, version: 2, text, attested: true },
    ]);
    await shot(page, 'teacher-4-submitted', { full: true });

    await reopen(TEACHER.replace('#', '/#')); // The trailing-slash form must work too.
    await visible(page.getByRole('heading', { name: 'This link is no longer available' }));
    await shot(page, 'teacher-5-closed', { full: true });
    assert.ok(calls.every((call) => !call.headers.authorization), 'Teacher calls must be anonymous');
  },
};

const student = {
  name: 'student',
  url: `${HARNESS}?view=student`,
  api: studentApi,
  ready: (page) => page.getByRole('link', { name: /The garden that taught me to count/ }),
  async run({ page, calls }) {
    const dialog = page.getByRole('dialog');
    const button = (name) => dialog.getByRole('button', { name, exact: true });
    const letters = page.getByRole('region', { name: 'Letters of recommendation', exact: true });
    const card = (name) => letters.getByRole('button', { name: new RegExp(name) });
    const views = page.getByRole('navigation', { name: 'Writing views', exact: true });
    const tab = (name) => views.getByRole('link', { name, exact: true });
    const essay = student.ready(page);
    const pageTop = () => page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));

    // The real writing page opens on essays; letters are its second view.
    await visible(page.getByRole('heading', { name: 'Your writing', exact: true }));
    await visible(page.getByRole('button', { name: 'New draft', exact: true }));
    assert.equal(await tab('Essays').getAttribute('aria-current'), 'page');
    assert.equal(await letters.count(), 0, 'Letters must not sit below the essays');
    await pageTop();
    await shot(page, 'student-0-writing');

    await tab('Recommendation letters').click();
    await visible(card(NAMES.teacher));
    await visible(card(NAMES.otherTeacher));
    assert.equal(await tab('Recommendation letters').getAttribute('aria-current'), 'page');
    assert.equal(await essay.count(), 0, 'Essays must not sit above the letters');
    await visible(page.getByRole('heading', { name: 'Your writing', exact: true }));
    await pageTop();
    await shot(page, 'student-1-list');

    // The header button; the dashed tile's name also includes its hint.
    await page.getByRole('button', { name: 'New request', exact: true }).click();
    await visible(dialog.getByText('New letter request', { exact: true }));
    const steps = dialog.getByRole('navigation', { name: 'Request steps', exact: true });
    assert.ok(
      await steps.evaluate((element) => element.scrollWidth <= element.clientWidth),
      'Every editor step must fit without scrolling',
    );
    if (PHONE) await visible(dialog.getByText('Step 1 of 4', { exact: true }));
    await shot(page, 'student-2-new');
    await button('Close').click();
    await dialog.waitFor({ state: 'detached' });

    await card(NAMES.teacher).click();
    await visible(dialog.getByText('Name the field you want to study.', { exact: true }));
    await shot(page, 'student-3-feedback');
    await button('Revise request').click();
    await button('Personal goals').click();
    if (PHONE) await visible(dialog.getByText('Step 4 of 4', { exact: true }));
    await button('Use suggestion').click();
    assert.equal(await page.locator('#rec-goals').inputValue(), SUGGESTION);
    await shot(page, 'student-4-revise');
    await button('Send again').click();
    await visible(dialog.getByText(`${NAMES.counselor} is reviewing your request`));
    // The "sent" toast covers the teacher's name: let it appear, then wait until it is gone.
    await page.waitForTimeout(400);
    await page.locator('.ant-message-notice').first().waitFor({ state: 'hidden', timeout: 15_000 });
    if (PHONE) {
      const withdraw = await button('Withdraw request').boundingBox();
      const close = await dialog.locator('.applicant-actions').getByRole('button', { name: 'Close' }).boundingBox();
      assert.ok(withdraw && close && withdraw.height >= 44 && close.height >= 44,
        'Both phone actions must be at least 44px high');
      assert.ok(close.y >= withdraw.y + withdraw.height && close.x === withdraw.x && close.width === withdraw.width,
        'Phone actions must stack with matching widths');
    }
    await shot(page, 'student-5-resubmitted');

    const writes = calls.filter((call) => call.method !== 'GET');
    assert.deepEqual(writes.map((call) => [call.method, call.path, call.body.version]), [
      ['PUT', `/recommendations/${LETTER}`, 3],
      ['POST', `/recommendations/${LETTER}/submit`, 4],
    ]);
    assert.equal(writes[0].body.answers.goals, SUGGESTION);
  },
};

const pairing = {
  name: 'student pairing',
  url: student.url + '&letter=' + LETTER,
  ready: student.ready,
  api() {
    const api = studentApi();
    let checks = 0;
    return (call) => {
      // No pairing at first, then paired, then expired.
      if (call.path === '/recommendations/counselors' && ++checks !== 2) return [200, []];
      return api(call);
    };
  },
  async run({ page, calls }) {
    const tabs = page.getByRole('navigation', { name: 'Writing views' });
    const focus = () => page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await page.waitForLoadState('networkidle');
    assert.equal(await tabs.count(), 0);
    assert.equal(calls.some(call => call.path === '/recommendations'), false);
    await shot(page, 'student-unpaired');
    await focus();
    await visible(tabs);
    await tabs.getByRole('link', { name: 'Recommendation letters' }).click();
    await visible(page.getByRole('button', { name: 'New request', exact: true }));
    await focus();
    await visible(student.ready(page));
    assert.equal(await tabs.count(), 0);
    assert.equal(await page.getByRole('button', { name: 'New request' }).count(), 0);
  },
};

async function runScenario(browser, scenario) {
  // The first load may reload while Vite optimises dependencies, so warm up
  // separately. Problems from that pass are only shown if it never settles.
  const warm = await openContext(browser, scenario, 5_000);
  const load = async () => {
    await warm.page.goto(scenario.url, { timeout: 90_000 });
    await visible(scenario.ready(warm.page), 90_000);
  };
  try {
    await Promise.race([load(), warm.crashed]);
  } catch (error) {
    await shot(warm.page, `${scenario.name}-failure`, { full: true }).catch(() => {});
    throw new Error([error.message, ...warm.problems].join('\n  '));
  } finally {
    await warm.context.close();
  }

  const session = await openContext(browser, scenario);
  const failures = [];
  const run = async () => {
    await session.page.goto(scenario.url);
    await visible(scenario.ready(session.page));
    await scenario.run(session);
  };
  try {
    await Promise.race([run(), session.crashed]);
  } catch (error) {
    failures.push(error.message);
    await shot(session.page, `${scenario.name}-failure`, { full: true }).catch(() => {});
  } finally {
    await session.context.close();
  }
  for (const note of session.notes) console.log(`NOTE ${scenario.name}: ${note}`);
  failures.push(...session.problems);
  if (failures.length) throw new Error(failures.join('\n  '));
}

async function main() {
  assert.ok(OUT, 'Set OUT to the screenshot directory');
  fs.mkdirSync(OUT, { recursive: true });
  let failed = false;

  const browser = await chromium.launch({
    channel: 'chrome',
    headless: true,
    // Second barrier behind the route handler; also covers WebSockets.
    args: ['--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1'],
  });
  try {
    for (const scenario of PREVIEW ? [teacher] : [pairing, student, counselor, teacher]) {
      try {
        await runScenario(browser, scenario);
        console.log(`PASS ${scenario.name}`);
      } catch (error) {
        failed = true;
        console.error(`FAIL ${scenario.name}\n  ${error.message}`);
      }
    }
  } finally {
    await browser.close();
  }
  if (failed) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
