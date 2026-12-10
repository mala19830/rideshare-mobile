import { beforeEach, expect, test, vi } from "vitest";

const { session, read, send, accept } = vi.hoisted(() => ({
  session: vi.fn(), read: vi.fn(), send: vi.fn(), accept: vi.fn(),
}));
vi.mock("next-auth", () => ({ getServerSession: session }));
vi.mock("@/lib/auth", () => ({ authOptions: {} }));
vi.mock("@/lib/kerkesat", () => ({ lexoGjendjen: read, dergoKerkesen: send, pranoKerkesen: accept }));
import { GET, POST } from "./route";

const context = { params: Promise.resolve({ id: "test-ride" }) };
const url = "http://localhost:3000/api/udhetimet/test-ride/gjendja";
const post = (body: unknown, origin = "http://localhost:3000") => POST(new Request(url, {
  method: "POST", headers: { origin, "Content-Type": "application/json" }, body: JSON.stringify(body),
}), context);
beforeEach(() => {
  vi.resetAllMocks();
  session.mockResolvedValue({ user: { githubId: "session-user" } });
});

test("anonimi nuk lexon ose shkruan", async () => {
  session.mockResolvedValue(null);
  expect((await GET(new Request(url), context)).status).toBe(401);
  expect((await post({ action: "request" })).status).toBe(401);
  expect((await POST(new Request(url, { method: "POST" }), context)).status).toBe(401);
  expect(read).not.toHaveBeenCalled();
  expect(send).not.toHaveBeenCalled();
});
test("leximi është privat dhe nuk shkruan", async () => {
  read.mockResolvedValue({ driver: false, requests: [] });
  const response = await GET(new Request(url), context);
  expect(response.headers.get("cache-control")).toBe("private, no-store");
  expect(read).toHaveBeenCalledWith("session-user", "test-ride");
  expect(send).not.toHaveBeenCalled();
  expect(accept).not.toHaveBeenCalled();
  expect((await GET(new Request(url + "?driver=1"), context)).status).toBe(403);
});
test("identiteti vjen vetëm nga sesioni dhe refuzohet origjina e huaj", async () => {
  send.mockResolvedValue(true);
  expect((await post({ action: "request", passenger_id: "forged" })).status).toBe(200);
  expect(send).toHaveBeenCalledWith("session-user", "test-ride");
  expect((await post({ action: "request" }, "https://other.example")).status).toBe(403);
  expect(send).toHaveBeenCalledTimes(1);
});
test.each([
  ["accepted", 200], ["full", 409], ["conflict", 409], ["forbidden", 403], ["missing", 404],
])("rezultati %s kthen HTTP %i", async (result, status) => {
  accept.mockResolvedValue(result);
  expect((await post({ action: "accept", requestId: "1" })).status).toBe(status);
});
test.each(["bad", "0", "-1", "01", "1.5", "1\n", "9223372036854775808", 1, null])(
  "ID e pavlefshme %j refuzohet para databazës", async (requestId) => {
    expect((await post({ action: "accept", requestId })).status).toBe(400);
    expect(accept).not.toHaveBeenCalled();
  },
);
test("BIGINT maksimal kalon pa humbje precizioni dhe identiteti vjen nga sesioni", async () => {
  accept.mockResolvedValue("accepted");
  const requestId = "9223372036854775807";
  const response = await post({ action: "accept", requestId, role: "shofer", ownerId: "forged", userId: "forged", vende: 99 });
  expect(response.status).toBe(200);
  expect(accept).toHaveBeenCalledWith("session-user", "test-ride", requestId);
});
test("JSON i dëmtuar refuzohet me 400", async () => {
  const response = await POST(new Request(url, {
    method: "POST", headers: { origin: "http://localhost:3000" }, body: "{",
  }), context);
  expect(response.status).toBe(400);
  expect(accept).not.toHaveBeenCalled();
  expect(send).not.toHaveBeenCalled();
});
test("host-i lokal pranohet edhe kur serveri dëgjon në 0.0.0.0", async () => {
  send.mockResolvedValue(true);
  const response = await POST(new Request(url.replace("localhost", "0.0.0.0"), {
    method: "POST", headers: { origin: "http://localhost:3000", host: "localhost:3000" },
    body: JSON.stringify({ action: "request" }),
  }), context);
  expect(response.status).toBe(200);
});
test("gabimet e databazës nuk zbulojnë sekretet", async () => {
  read.mockRejectedValue(new Error("secret"));
  const response = await GET(new Request(url), context);
  expect(response.status).toBe(503);
  expect(await response.text()).not.toContain("secret");
});
