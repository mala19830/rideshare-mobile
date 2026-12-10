import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { dergoKerkesen, lexoGjendjen, pranoKerkesen } from "@/lib/kerkesat";

export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store", Vary: "Cookie" };
const reply = (body: unknown, status = 200) => Response.json(body, { status, headers });
type Context = { params: Promise<{ id: string }> };

function isRequestId(value: unknown): value is string {
  return typeof value === "string" && /^[1-9]\d{0,18}$/.test(value)
    && (value.length < 19 || value <= "9223372036854775807");
}

export async function GET(request: Request, { params }: Context) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user.githubId) return reply({ error: "Hyr me GitHub." }, 401);
    const { id } = await params;
    const state = await lexoGjendjen(session.user.githubId, id);
    if (!state) return reply({ error: "Udhëtimi mungon." }, 404);
    if (new URL(request.url).searchParams.get("driver") === "1" && !state.driver) {
      return reply({ error: "Nuk je shoferi pronar." }, 403);
    }
    return reply(state);
  } catch {
    return reply({ error: "Nuk u lexua gjendja." }, 503);
  }
}

export async function POST(request: Request, { params }: Context) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user.githubId) return reply({ error: "Hyr me GitHub." }, 401);
    const target = new URL(request.url);
    const expectedOrigin = `${target.protocol}//${request.headers.get("host") ?? target.host}`;
    if (request.headers.get("origin") !== expectedOrigin) {
      return reply({ error: "Origjinë e palejuar." }, 403);
    }
    const { id } = await params;
    const body = await request.json().catch(() => null);
    if (body?.action === "request") {
      if (!await dergoKerkesen(session.user.githubId, id)) {
        return reply({ error: "Kërkesa nuk mund të dërgohet." }, 409);
      }
    } else if (body?.action === "accept") {
      if (!isRequestId(body.requestId)) return reply({ error: "ID e kërkesës është e pavlefshme." }, 400);
      const result = await pranoKerkesen(session.user.githubId, id, body.requestId);
      if (result === "forbidden") return reply({ error: "Vetëm shoferi pronar mund ta pranojë kërkesën." }, 403);
      if (result === "missing") return reply({ error: "Kërkesa nuk gjendet në këtë udhëtim." }, 404);
      if (result === "full") return reply({ error: "Nuk ka vende të lira." }, 409);
      if (result === "conflict") return reply({ error: "Kërkesa nuk është më në pritje." }, 409);
      if (result !== "accepted") throw new Error("Rezultat i panjohur nga databaza.");
    } else {
      return reply({ error: "Veprim i pavlefshëm." }, 400);
    }
    return reply({ ok: true });
  } catch {
    return reply({ error: "Veprimi nuk u konfirmua. Provo përsëri." }, 503);
  }
}
