import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { pathToFileURL } from "node:url";
import { neon, Pool } from "@neondatabase/serverless";
import { encode } from "next-auth/jwt";

// Sesionet e provës përdoren vetëm në serverin lokal ose në domenin e projektit.
const base = process.argv[2] ?? "http://localhost:3000";
assert(["http://localhost:3000", "https://rideshare-mobile-sage.vercel.app"].includes(base), "Adresë e palejuar për provat.");
const { DATABASE_URL, NEXTAUTH_SECRET, RIDESHARE_PLAYWRIGHT_MODULE } = process.env;
assert(DATABASE_URL && NEXTAUTH_SECRET, "Kërkohen DATABASE_URL dhe NEXTAUTH_SECRET.");
const sql = neon(DATABASE_URL);
const prefix = `J12-${randomUUID()}`;
const driver = `${prefix}-driver`;
const otherDriver = `${prefix}-other-driver`;
const arta = `${prefix}-arta`;
const lira = `${prefix}-lira`;
const users = [driver, otherDriver, arta, lira];
const rides = ["valid", "denied", "race-a", "race-b"].map(name => `${prefix}-${name}`);
const apiPath = ride => `/api/udhetimet/${ride}/gjendja`;
const secureCookie = base.startsWith("https:");
const cookieName = secureCookie ? "__Secure-next-auth.session-token" : "next-auth.session-token";
const tokens = new Map();

async function http(ride, user, body) {
  const headers = { Origin: base };
  if (user) headers.Cookie = `${cookieName}=${tokens.get(user)}`;
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const response = await fetch(base + apiPath(ride), {
    headers, method: body === undefined ? "GET" : "POST",
    body: typeof body === "string" ? body : JSON.stringify(body),
    signal: AbortSignal.timeout(20000), redirect: "error",
  });
  return { code: response.status, body: await response.json() };
}

const accept = (ride, user, requestId, fields = {}) =>
  http(ride, user, { action: "accept", requestId, ...fields });

async function snapshot(ride) {
  const [state] = await sql`
    SELECT u.vende AS seats,
      COALESCE((SELECT json_agg(json_build_object('id', k.id::text, 'status', k.status) ORDER BY k.id)
       FROM kerkesat k WHERE k.ride_id = u.id), '[]') AS requests,
      (SELECT count(*)::int FROM njoftimet n JOIN kerkesat k ON k.id = n.request_id
       WHERE k.ride_id = u.id) AS notifications
    FROM udhetimet u WHERE u.id = ${ride}
  `;
  return state;
}

async function seed() {
  await sql.transaction([
    sql`INSERT INTO profilet (github_id, emri, roli) VALUES
      (${driver}, 'Dritoni Java 12', 'shofer'), (${otherDriver}, 'Shoferi tjetër Java 12', 'shofer'),
      (${arta}, 'Arta Java 12', 'udhetar'), (${lira}, 'Lira Java 12', 'udhetar')`,
    ...rides.flatMap((ride, index) => [
      sql`INSERT INTO udhetimet (id, nisja, destinacioni, ora, vendtakimi, vende, shofer_id)
        VALUES (${ride}, 'Ferizaj', 'AAB', '08:15', 'Stacioni', ${index < 2 ? 2 : 1}, ${driver})`,
      ...(index === 0 ? [] : [sql`INSERT INTO kerkesat (ride_id, passenger_id) VALUES (${ride}, ${arta})`]),
      ...(index < 2 ? [] : [sql`INSERT INTO kerkesat (ride_id, passenger_id) VALUES (${ride}, ${lira})`]),
    ]),
  ]);
}

async function clean() {
  await sql.transaction([
    sql`DELETE FROM njoftimet WHERE request_id IN (SELECT id FROM kerkesat WHERE ride_id = ANY(${rides}::text[]))`,
    sql`DELETE FROM kerkesat WHERE ride_id = ANY(${rides}::text[])`,
    sql`DELETE FROM udhetimet WHERE id = ANY(${rides}::text[])`,
    sql`DELETE FROM profilet WHERE github_id = ANY(${users}::text[])`,
  ]);
  const [row] = await sql`SELECT count(*)::int AS remaining FROM udhetimet WHERE id = ANY(${rides}::text[])`;
  assert.equal(row.remaining, 0);
}

async function openScreen(browser, ride, user) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: "block",
  });
  await context.addCookies([{ name: cookieName, value: tokens.get(user), url: base, secure: secureCookie, httpOnly: true, sameSite: "Lax" }]);
  const page = await context.newPage();
  await page.goto(`${base}/udhetimi/${ride}/kerkesa`);
  await page.getByText("Gjendja u lexua nga serveri", { exact: true }).waitFor();
  return page;
}

async function screenSeats(page, seats) {
  await page.waitForFunction(value => document.querySelector('[data-testid="ride-seats"]')?.textContent === String(value), seats);
}

async function validCase(browser) {
  const [ride] = rides;
  const initial = await snapshot(ride);
  assert.deepEqual(initial, { seats: 2, requests: [], notifications: 0 });
  const [owner, passenger] = browser
    ? await Promise.all([openScreen(browser, ride, driver), openScreen(browser, ride, arta)])
    : [];
  if (browser) {
    await Promise.all([screenSeats(owner, 2), screenSeats(passenger, 2)]);
    await passenger.getByText("Pa kërkesë", { exact: true }).waitFor();
    const [sent] = await Promise.all([
      passenger.waitForResponse(response => response.url().endsWith(apiPath(ride)) && response.request().method() === "POST"),
      passenger.getByRole("button", { name: "Kërko një vend" }).tap(),
    ]);
    assert.equal(sent.status(), 200);
    await passenger.getByText("Në pritje", { exact: true }).waitFor();
  } else {
    assert.equal((await http(ride, arta, { action: "request" })).code, 200);
  }
  const before = await snapshot(ride);
  assert.equal(before.requests.length, 1);
  const [{ id }] = before.requests;
  assert.deepEqual(before, { seats: 2, requests: [{ id, status: "pending" }], notifications: 0 });
  if (browser) {
    const button = owner.getByRole("button", { name: "Prano kërkesën" });
    await owner.route(`**${apiPath(ride)}`, async route => {
      if (route.request().method() === "POST") {
        try {
          await owner.getByRole("button", { name: "Duke ruajtur…" }).waitFor({ timeout: 3000 });
          assert(await owner.getByRole("button", { name: "Duke ruajtur…" }).isDisabled());
          assert.equal(await owner.getByText("Pranimi u ruajt", { exact: true }).count(), 0);
        } catch {
          await route.abort();
          return;
        }
      }
      await route.continue();
    });
    const [first] = await Promise.all([
      owner.waitForResponse(response => response.url().endsWith(apiPath(ride)) && response.request().method() === "POST"),
      button.tap(),
    ]);
    assert.equal(first.status(), 200);
    await owner.getByText("Pranimi u ruajt", { exact: true }).waitFor();
    await owner.getByText(`Kërkesa ${id}: U pranua`, { exact: true }).waitFor();
    await passenger.getByText("U pranua · Vendi u konfirmua", { exact: true }).waitFor();
    await Promise.all([screenSeats(owner, 1), screenSeats(passenger, 1)]);
    await Promise.all([owner.context().close(), passenger.context().close()]);
  } else {
    assert.equal((await accept(ride, driver, id)).code, 200);
  }
  const after = await snapshot(ride);
  assert.deepEqual(after, { seats: 1, requests: [{ id, status: "accepted" }], notifications: 1 });
  assert.equal((await accept(ride, driver, id)).code, 200);
  const replay = await snapshot(ride);
  assert.deepEqual(replay, after);
  console.log(JSON.stringify({ case: 1, base, ride, initial, before, after, replay, codes: [200, 200, 200], browser: Boolean(browser) }));
}

async function deniedCase() {
  const ride = rides[1];
  const before = await snapshot(ride);
  const [{ id }] = before.requests;
  assert.deepEqual(before, { seats: 2, requests: [{ id, status: "pending" }], notifications: 0 });
  const attempts = [
    ["invalid-id", 400, () => accept(ride, driver, "K-42")],
    ["out-of-range", 400, () => accept(ride, driver, "9223372036854775808")],
    ["malformed-json", 400, () => http(ride, driver, "{")],
    ["anonymous", 401, () => accept(ride, null, id)],
    ["passenger", 403, () => accept(ride, arta, id)],
    ["other-driver", 403, () => accept(ride, otherDriver, id)],
    ["forged-fields", 403, () => accept(ride, arta, id, { role: "shofer", ownerId: driver, userId: driver, vende: 99, seats: 99 })],
    ["missing-as-owner", 404, () => accept(ride, driver, "9223372036854775807")],
    ["missing-as-passenger", 403, () => accept(ride, arta, "9223372036854775807")],
  ];
  const responses = [];
  for (const [test, expected, run] of attempts) {
    const result = await run();
    assert.equal(result.code, expected, test);
    assert.deepEqual(await snapshot(ride), before, test);
    responses.push({ test, code: result.code, message: result.body.error });
  }
  await assert.rejects(sql`UPDATE udhetimet SET vende = -1 WHERE id = ${ride}`, { code: "23514" });
  await assert.rejects(sql.transaction([
    sql`SELECT prano_kerkesen(${ride}, ${id}::bigint, ${driver})`,
    sql`SELECT 1 / 0`,
  ]), { code: "22012" });
  const after = await snapshot(ride);
  assert.deepEqual(after, before);
  console.log(JSON.stringify({ case: 2, ride, before, after, responses, check: "23514", rollback: "22012" }));
}

async function pendingAcceptances(blockerPid) {
  const deadline = Date.now() + 8000;
  while (Date.now() < deadline) {
    const waiting = await sql`
      WITH RECURSIVE blocked(pid) AS (
        SELECT ${blockerPid}::int
        UNION
        SELECT a.pid FROM pg_stat_activity a JOIN blocked b ON b.pid = ANY(pg_blocking_pids(a.pid))
        WHERE a.wait_event_type = 'Lock' AND a.query LIKE 'SELECT prano_kerkesen(%'
      )
      SELECT pid FROM blocked WHERE pid <> ${blockerPid} ORDER BY pid
    `;
    if (waiting.length === 2) return waiting.map(row => row.pid);
    await delay(100);
  }
  assert.fail("Dy thirrjet nuk u vëzhguan njëkohësisht duke pritur në PostgreSQL.");
}

async function raceCase(browser, index, reversed) {
  const ride = rides[index];
  const before = await snapshot(ride);
  assert.equal(before.seats, 1);
  assert.deepEqual(before.requests.map(row => row.status), ["pending", "pending"]);
  const screens = browser ? await Promise.all([openScreen(browser, ride, arta), openScreen(browser, ride, lira)]) : [];
  await Promise.all(screens.map(async screen => {
    await screenSeats(screen, 1);
    await screen.getByText("Në pritje", { exact: true }).waitFor();
  }));
  const [a, b] = before.requests.map(row => row.id);
  const order = reversed ? [b, a] : [a, b];
  const pool = new Pool({ connectionString: DATABASE_URL, connectionTimeoutMillis: 5000 });
  let blocker;
  let requests;
  let waitingPids;
  try {
    blocker = await pool.connect();
    await blocker.query("BEGIN");
    await blocker.query("SELECT id FROM udhetimet WHERE id = $1 FOR UPDATE", [ride]);
    const { rows: [{ pid }] } = await blocker.query("SELECT pg_backend_pid() AS pid");
    requests = Promise.allSettled(order.map(id => accept(ride, driver, id)));
    waitingPids = await pendingAcceptances(pid);
  } finally {
    try {
      await blocker?.query("ROLLBACK");
    } finally {
      blocker?.release();
      await pool.end();
      await requests;
    }
  }
  const responses = await requests;
  const codes = responses.map(response => {
    assert.equal(response.status, "fulfilled", "Thirrja e pranimit duhet të kthejë përgjigje HTTP.");
    return response.value.code;
  });
  assert.deepEqual([...codes].sort(), [200, 409]);
  const after = await snapshot(ride);
  assert.deepEqual(after, {
    seats: 0, notifications: 1,
    requests: before.requests.map(({ id }) => ({ id, status: codes[order.indexOf(id)] === 200 ? "accepted" : "pending" })),
  });
  const pending = after.requests.find(row => row.status === "pending");
  assert.equal((await accept(ride, driver, pending.id)).code, 409);
  assert.deepEqual(await snapshot(ride), after);
  await Promise.all(screens.map(async (screen, i) => {
    await screenSeats(screen, 0);
    await screen.getByText(after.requests[i].status === "accepted" ? "U pranua · Vendi u konfirmua" : "Në pritje", { exact: true }).waitFor();
    await screen.context().close();
  }));
  console.log(JSON.stringify({ case: 3, ride, before, order, waitingPids, codes, after, retry: 409, browser: Boolean(browser) }));
}

async function main() {
  assert.equal((await http(rides[0], null)).code, 401, "Rruga e gjendjes duhet të refuzojë leximin anonim.");
  let browser;
  let seeded = false;
  try {
    if (RIDESHARE_PLAYWRIGHT_MODULE) {
      const { chromium } = await import(pathToFileURL(RIDESHARE_PLAYWRIGHT_MODULE).href);
      browser = await chromium.launch({ channel: "msedge" });
    }
    for (const githubId of users) {
      tokens.set(githubId, await encode({ secret: NEXTAUTH_SECRET, token: { githubId }, maxAge: 900 }));
    }
    await seed();
    seeded = true;
    await validCase(browser);
    await deniedCase();
    await raceCase(browser, 2, false);
    await raceCase(browser, 3, true);
  } finally {
    try {
      if (seeded) {
        await clean();
        console.log(JSON.stringify({ cleaned: true, prefix }));
      }
    } finally {
      await browser?.close();
    }
  }
}

main().catch(error => {
  console.error(error.code ?? error.name, error instanceof assert.AssertionError ? error.message : "");
  process.exitCode = 1;
});
