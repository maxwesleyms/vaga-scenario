import { describe, expect, it } from "vitest";
import { buildIcs, googleCalendarUrl, outlookCalendarUrl } from "@/lib/calendar";
import { dayBars } from "@/lib/timeline";
import { routeTo } from "@/lib/route";
import { PLAN_TOWER, PLAN_ROOMS, PLAN_SPOTS, PLAN_UPPER_BOUNDS, PLAN_UPPER_SPOTS } from "@/lib/plan";
import { spotStatus } from "@/lib/status";
import { formatPeriod, zonedToUtc } from "@/lib/time";
import { parseContact, password } from "@/lib/validation";
import { shareMessage, whatsappUrl } from "@/lib/whatsapp";
import { decrypt, encrypt } from "@/server/crypto";

const start = zonedToUtc("2027-01-15", "08:00")!, end = zonedToUtc("2027-01-15", "18:00")!;
const event = { uid: "abc", start, end, updated: start, spot: "G-025", condominium: "Cenário", location: "Térreo, edifício garagem", url: "https://exemplo/r/" + "t".repeat(60) };

describe("fuso horário", () => {
  it("converte São Paulo para UTC, inclusive em horário de verão histórico", () => {
    expect(start.toISOString()).toBe("2027-01-15T11:00:00.000Z");
    expect(zonedToUtc("2018-12-01", "08:00")!.toISOString()).toBe("2018-12-01T10:00:00.000Z");
    expect(zonedToUtc("2018-11-04", "00:30")).toBeNull();
    expect(zonedToUtc("2027-02-30", "08:00")).toBeNull();
    expect(formatPeriod(start, end)).toBe("15/01/2027, 08:00 às 18:00");
  });
});

describe("calendário", () => {
  const ics = buildIcs(event);
  const plain = ics.replace(/\r\n /g, "");
  it("traz título, horários e os dois lembretes", () => {
    expect(plain).toContain("SUMMARY:VAGAS ONEVOLT - Utilização de vaga");
    expect(plain).toContain("DTSTART:20270115T110000Z\r\nDTEND:20270115T210000Z");
    expect(plain).toContain("TRIGGER:-PT1H");
    expect(plain).toMatch(/TRIGGER;RELATED=END:PT0S\r\nDESCRIPTION:A liberação da vaga G-025 foi encerrada/);
    expect(plain).toContain("Térreo\\, edifício garagem");
  });
  it("respeita CRLF e o limite de 75 octetos", () => {
    expect(ics.replace(/\r\n/g, "")).not.toMatch(/[\r\n]/);
    for (const l of ics.split("\r\n")) expect(Buffer.byteLength(l)).toBeLessThanOrEqual(75);
  });
  it("gera links do Google e do Outlook com o mesmo período", () => {
    expect(new URL(googleCalendarUrl(event)).searchParams.get("dates")).toBe("20270115T110000Z/20270115T210000Z");
    expect(new URL(outlookCalendarUrl(event)).searchParams.get("startdt")).toBe("2027-01-15T11:00:00.000Z");
    expect(outlookCalendarUrl(event)).not.toContain("+");
  });
});

it("mensagem do WhatsApp contém o necessário e o link íntegro", () => {
  const text = shareMessage({ spot: "G-025", condominium: "Cenário", start, end, url: "https://exemplo/v/tok" });
  for (const s of ["VAGAS ONEVOLT", "Vaga: G-025", "Condomínio: Cenário", "15/01/2027 às 08:00", "15/01/2027 às 18:00", "https://exemplo/v/tok"]) expect(text).toContain(s);
  expect(new URL(whatsappUrl(text)).searchParams.get("text")).toBe(text);
});

it("estado da vaga segue liberações e reservas", () => {
  const t = (h: number) => new Date(h * 3_600_000), rel = { id: "r", startsAt: t(10), endsAt: t(20) }, res = { ...rel, releaseId: "r" };
  expect(spotStatus(false, [rel], [], t(12))).toBe("inactive");
  expect(spotStatus(true, [], [], t(12))).toBe("busy");
  expect(spotStatus(true, [rel], [], t(12))).toBe("available");
  expect(spotStatus(true, [rel], [], t(5))).toBe("upcoming");
  expect(spotStatus(true, [rel], [res], t(5))).toBe("reserved");
  expect(spotStatus(true, [rel], [res], t(12))).toBe("busy");
  expect(spotStatus(true, [rel], [res], t(20))).toBe("busy");
});

it("planta do segundo piso: vagas 64 a 99, sem sobreposição e dentro da laje", () => {
  expect(PLAN_UPPER_SPOTS.map((s) => Number(s.identifier.slice(2))).sort((a, b) => a - b)).toEqual(Array.from({ length: 36 }, (_, i) => i + 64));
  const b = PLAN_UPPER_BOUNDS, e = 0.06, boxes = [...PLAN_UPPER_SPOTS.map((s) => ({ name: s.identifier, ...s.plan })), ...PLAN_ROOMS];
  for (const [i, p] of boxes.entries()) {
    expect(p.x >= b.x && p.y >= b.y && p.x + p.w <= b.x + b.w && p.y + p.h <= b.y + b.h, p.name).toBe(true);
    for (const q of boxes.slice(i + 1)) expect(p.x + p.w - e <= q.x || q.x + q.w - e <= p.x || p.y + p.h - e <= q.y || q.y + q.h - e <= p.y, `${p.name} x ${q.name}`).toBe(true);
  }
});
it("planta: 63 vagas numeradas, 5 externas, sem sobreposição", () => {
  expect(PLAN_SPOTS.filter((s) => s.identifier.startsWith("G-"))).toHaveLength(63);
  expect(PLAN_SPOTS).toHaveLength(68);
  for (const [i, a] of PLAN_SPOTS.entries()) for (const b of PLAN_SPOTS.slice(i + 1)) {
    const p = a.plan, q = b.plan, e = 0.06;
    expect(p.x + p.w - e > q.x && q.x + q.w - e > p.x && p.y + p.h - e > q.y && q.y + q.h - e > p.y, `${a.identifier} x ${b.identifier}`).toBe(false);
  }
});

it("contato, senha e cifra", () => {
  expect(parseContact("(15) 99999-0000")).toEqual({ kind: "phone", value: "+5515999990000" });
  expect(parseContact("+55 15 99999-0000")!.value).toBe("+5515999990000");
  expect(parseContact("A@B.com")!.value).toBe("a@b.com");
  expect(parseContact("123")).toBeNull();
  expect(password.safeParse("senha12345").success).toBe(false);
  expect(password.safeParse("Garagem#Segura27").success).toBe(true);
  const c = encrypt("segredo");
  expect(decrypt(c)).toBe("segredo");
  expect(decrypt(c.slice(0, -3) + "AAA")).toBeNull();
});

it("há um caminho da rua até cada vaga das plantas, sem atravessar a torre nem outra vaga", () => {
  for (const [list, floor] of [[PLAN_SPOTS, 0], [PLAN_UPPER_SPOTS, 1]] as const) for (const s of list) {
    const r = routeTo(s.plan, floor)!, end = r.points.at(-1)!;
    expect(r.points[0]!.x, s.identifier).toBeLessThan(-9);
    expect([end.x, end.y]).toEqual([expect.closeTo(s.plan.x + s.plan.w / 2, 5), expect.closeTo(s.plan.y + s.plan.h / 2, 5)]);
    expect(end.z > 3, s.identifier).toBe(floor === 1);
    expect(r.steps.at(-1)!.text).toContain(s.identifier);
    const walls = [...list.filter((o) => o !== s).map((o) => ({ name: o.identifier, ...o.plan })), { name: "torre", ...PLAN_TOWER }, ...(floor ? PLAN_ROOMS : [])];
    for (const p of r.points) for (const w of walls) expect(p.x > w.x && p.x < w.x + w.w && p.y > w.y && p.y < w.y + w.h, `${s.identifier} passa por ${w.name}`).toBe(false);
  }
  const g = PLAN_SPOTS.find((s) => s.identifier === "G-025")!;
  expect(routeTo(g.plan, 0)!.steps.map((x) => /esquerda|direita/.exec(x.text)?.[0])).toEqual(["esquerda", undefined, "direita", "esquerda", "esquerda"]);
  expect(routeTo(g.plan, 2)).toBeNull();
  expect(routeTo({ ...g.plan, x: 3.33 }, 0)).toBeNull();
  expect(routeTo(null, 0)).toBeNull();
});

it("linha do tempo separa o que está disponível em cada dia", () => {
  const at = (s: string) => new Date(`${s}:00-03:00`);
  expect(dayBars(at("2027-01-15T06:00"), at("2027-01-15T18:00"))).toEqual([{ key: "2027-01-15", day: "2027-01-15", label: "sexta-feira, 15/01/2027", from: 0.25, to: 0.75, text: "Disponível das 06:00 às 18:00" }]);
  const night = dayBars(at("2027-01-15T18:00"), at("2027-01-16T06:00"));
  expect(night.map((b) => [b.from, b.to, b.text])).toEqual([[0.75, 1, "Disponível das 18:00 às 24:00"], [0, 0.25, "Disponível das 00:00 às 06:00"]]);
  // Termina à meia-noite: não cria um dia vazio. Dias inteiros seguidos viram uma linha só.
  expect(dayBars(at("2027-01-15T00:00"), at("2027-01-16T00:00")).map((b) => b.text)).toEqual(["Disponível o dia inteiro"]);
  const long = dayBars(at("2027-01-15T12:00"), at("2027-02-10T12:00"));
  expect(long).toHaveLength(3);
  expect(long[1]).toMatchObject({ label: "sábado, 16/01/2027 até 09/02/2027", text: "Disponível nestes dias inteiros" });
  // Virada do horário de verão (2018): o dia começou à 1h.
  expect(dayBars(new Date("2018-11-04T12:00:00Z"), new Date("2018-11-04T20:00:00Z"))).toHaveLength(1);
});
