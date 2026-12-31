import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import kernQuelle from "../../../server/src/realtime/ice-kern.ts?raw";
import serverQuelle from "../../../server/src/realtime/ice.ts?raw";
import { hatText, setzeSprachwahl, t } from "../i18n";
import { EisArena } from "./EisArena";
import IceClash from "./IceClash";
import type { Spieler, Stand } from "./sicht";

const { me } = vi.hoisted(() => ({ me: vi.fn() }));
vi.mock("../api", () => ({ api: { me } }));
vi.mock("../pinguin", () => ({
  Pinguin: ({ titel }: { titel?: string }) => <i>{titel}</i>,
}));
vi.mock("../klang", () => ({ spiele: vi.fn() }));
vi.mock("../laufzeit", async () => ({
  ...(await vi.importActual<typeof import("../laufzeit")>("../laufzeit")),
  apiBase: "https://staging.brauweg-spielen.de",
  wsUrl: () => "wss://staging.brauweg-spielen.de/ws",
}));

/** Ersatz für die Leitung zum Server; Nachrichten schickt der Test selbst. */
class Leitung {
  static OPEN = 1;
  static letzte: Leitung | null = null;
  readyState = 1;
  onopen: (() => void) | null = null;
  onmessage: ((e: { data: string }) => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor() {
    Leitung.letzte = this;
  }
  send(): void {}
  close(): void {
    this.readyState = 3;
    this.onclose?.();
  }
}
const nachricht = (n: unknown) =>
  act(() => Leitung.letzte!.onmessage!({ data: JSON.stringify(n) }));

const spieler = (id: string, name: string, rest: Partial<Spieler> = {}): Spieler => ({
  id,
  name,
  bot: false,
  x: 0,
  y: 0,
  winkel: 0,
  lebt: true,
  siege: 0,
  geplant: false,
  emote: "",
  emoteZeit: 0,
  anker: 0,
  item: "",
  bereit: false,
  verbunden: true,
  ...rest,
});
const stand = (rest: Partial<Stand> = {}): Stand => ({
  phase: "planung",
  code: "AB12CD34",
  ich: "a",
  host: "a",
  offen: false,
  warte: 0,
  zeit: 15,
  runde: 2,
  zug: 3,
  plan: null,
  radius: 260,
  warnung: false,
  gewinner: "",
  spieler: [spieler("a", "Ada"), spieler("b", "Flo", { geplant: true })],
  effekte: [],
  geschosse: [],
  fund: null,
  ...rest,
});
const knopf = (name: string | RegExp) => screen.getByRole("button", { name });
/** Wörter, die in keiner englischen Ansicht stehen dürfen. */
const DEUTSCH =
  /[äöüß]|\b(du|dein|deine|dich|und|oder|runde|zug|raum|spieler|freunde|bereit|plant|gewinnt|niemand|eis|zur|mit|alle)\b/i;

beforeEach(() => {
  vi.useFakeTimers();
  sessionStorage.clear();
  localStorage.clear();
  me.mockRejectedValue(new Error("Gast"));
  vi.stubGlobal("WebSocket", Leitung);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  setzeSprachwahl("de");
});

async function einstieg(sprache: "de" | "en") {
  setzeSprachwahl(sprache);
  await act(async () => {
    render(<IceClash />);
  });
}
async function raumOeffnen() {
  await einstieg("en");
  fireEvent.click(knopf("With friends · Create a room"));
  expect(screen.getByText("Fetching your ice floe…")).toBeTruthy();
  expect(knopf("Cancel")).toBeTruthy();
  act(() => Leitung.letzte!.onopen!());
}

describe("Ice Clash: Einstieg und Raum", () => {
  it.each([
    ["de", "Zurück", "Spielregeln", "Bleib auf dem Eis!", /Du hast 15 Sekunden/, "Dein Name", "Pinguin", /^Online spielen/, "Gegen Bots üben"],
    ["en", "Back", "Rules", "Stay on the ice!", /You have 15 seconds/, "Your name", "Penguin", /^Play online/, "Practice against bots"],
  ] as const)("Einstieg und Regeln (%s)", async (sprache, zurueck, regeln, titel, satz, feld, vorgabe, online, ueben) => {
    await einstieg(sprache);
    expect(knopf(zurueck)).toBeTruthy();
    expect(screen.getByLabelText(feld)).toHaveValue(vorgabe);
    expect(knopf(online)).toBeTruthy();
    expect(knopf(ueben)).toBeTruthy();
    fireEvent.click(knopf(regeln));
    expect(screen.getByRole("heading", { name: titel })).toBeTruthy();
    expect(screen.getByText(satz)).toBeTruthy();
    if (sprache === "en") expect(document.body.textContent).not.toMatch(DEUTSCH);
  });

  it.each([
    ["Pinguin", "en", "Your name", "Ada"],
    ["Penguin", "de", "Dein Name", "Ada"],
    ["Flocke", "de", "Dein Name", "Flocke"],
  ] as const)("gespeichert „%s“, Sprache %s: Kontoname nur statt der Vorgabe", async (gespeichert, sprache, feld, erwartet) => {
    localStorage.setItem("ice-name", gespeichert);
    me.mockResolvedValue({ avatar: {}, displayName: "Ada" });
    await einstieg(sprache);
    expect(screen.getByLabelText(feld)).toHaveValue(erwartet);
  });

  it("kennt die Vorgabe jeder Sprache", () => {
    const vorgaben = (["de", "en"] as const).map((sprache) => {
      setzeSprachwahl(sprache);
      return t("iceclash.vorgabename");
    });
    expect(vorgaben).toEqual(["Pinguin", "Penguin"]);
  });

  it("Raum, Suche und Endstand auf Englisch", async () => {
    await raumOeffnen();
    const sitze = [spieler("a", "Ada"), spieler("b", "Flo", { bot: true }), spieler("c", "Kim", { verbunden: false })];
    nachricht({ art: "stand", ...stand({ phase: "lobby", spieler: sitze }) });
    for (const text of [
      "YOUR ICE CREW", "Onto the ice together", "Room AB12CD34", "Your penguin from the wardrobe",
      "Not ready yet", "Computer", "Connection lost", "Empty seat", "Waiting for a friend",
    ])
      expect(screen.getByText(text)).toBeTruthy();
    for (const name of ["Invite friends ↗", "I'm ready", "Fill up with bots", "Start match", "Leave"])
      expect(knopf(name)).toBeTruthy();
    expect(document.body.textContent).not.toMatch(DEUTSCH);

    nachricht({ art: "stand", ...stand({ phase: "lobby", offen: true, warte: 12, spieler: sitze }) });
    expect(screen.getByText("Looking for players")).toBeTruthy();
    expect(screen.getByText("Bots fill the empty seats in 12 seconds.")).toBeTruthy();
    nachricht({ art: "stand", ...stand({ phase: "lobby", offen: true, warte: 1, spieler: sitze }) });
    expect(screen.getByText("Bots fill the empty seats in 1 second.")).toBeTruthy();

    nachricht({
      art: "stand",
      ...stand({ phase: "ende", gewinner: "b", spieler: [spieler("a", "Ada"), spieler("b", "Flo", { siege: 3 })] }),
    });
    expect(screen.getByRole("heading", { name: "Flo wins!" })).toBeTruthy();
    expect(screen.getByText("Winning penguin")).toBeTruthy();
    expect(knopf("To the game page")).toBeTruthy();
    expect(document.body.textContent).not.toMatch(DEUTSCH);
  });

  it("übersetzt eine Absage nach ihrer Kennung und zeigt sonst den Satz des Servers", async () => {
    await raumOeffnen();
    nachricht({ art: "fehler", grund: "voll", text: "Diese Runde ist bereits voll oder gestartet.", fatal: false });
    expect(screen.getByRole("alert")).toHaveTextContent("This match is already full or has already started.");
    nachricht({ art: "fehler", text: "Etwas anderes", fatal: false });
    expect(screen.getByRole("alert")).toHaveTextContent("Etwas anderes");
  });
});

describe("Ice Clash: Arena auf Englisch", () => {
  const arena = (s: Stand, verbunden = true) => <EisArena stand={s} verbunden={verbunden} senden={() => {}} />;

  it("Planen, Gleiten, Rundenende und Zuschauen", () => {
    setzeSprachwahl("en");
    const mitItem = [spieler("a", "Ada", { item: "anker" }), spieler("b", "Flo", { geplant: true })];
    const { container, rerender } = render(arena(stand({ spieler: mitItem, warnung: true })));
    expect(screen.getByLabelText(/^Ice arena:/)).toBeTruthy();
    expect(screen.getByText("ROUND 2 · MOVE 3")).toBeTruthy();
    expect(screen.getAllByText("You").length).toBeGreaterThan(0);
    expect(screen.getByText("planning")).toBeTruthy();
    expect(screen.getByText("✓ ready")).toBeTruthy();
    expect(screen.getByText("Swipe to aim. Longer = stronger.")).toBeTruthy();
    expect(knopf("Use ice anchor with this move")).toBeTruthy();
    expect(knopf("Stay put & lock in")).toBeTruthy();
    expect(screen.getByText("After this move the marked edge of the ice breaks off.")).toBeTruthy();
    for (const name of ["Zoom in", "Show the whole arena", "Zoom out"]) expect(knopf(name)).toBeTruthy();
    fireEvent.click(knopf("Emotes"));
    for (const name of ["Hello", "Haha", "Oops", "Hooray"]) expect(knopf(`Emote ${name}`)).toBeTruthy();
    expect(container.textContent).not.toMatch(DEUTSCH);

    rerender(arena(stand({ plan: { x: 1, y: 0, item: false, fest: true } })));
    expect(knopf("Locked in ✓")).toBeDisabled();
    expect(screen.getByText("Your move is locked in. Starting soon!")).toBeTruthy();
    rerender(arena(stand({ phase: "gleiten" })));
    expect(screen.getByText("Everyone slides")).toBeTruthy();
    expect(screen.getByText("All moves play out at the same time.")).toBeTruthy();
    rerender(arena(stand({ phase: "pause", gewinner: "b" })));
    expect(screen.getByText("End of round")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Flo wins this round" })).toBeTruthy();
    rerender(arena(stand({ phase: "pause" })));
    expect(screen.getByRole("heading", { name: "Nobody wins this round" })).toBeTruthy();
    rerender(arena(stand({ spieler: [spieler("a", "Ada", { lebt: false }), spieler("b", "Flo")] })));
    expect(screen.getByText("You're watching. You'll be back next round.")).toBeTruthy();
    rerender(arena(stand(), false));
    expect(screen.getByRole("status")).toHaveTextContent("Reconnecting…");
    expect(container.textContent).not.toMatch(DEUTSCH);
  });
});

describe("Ice Clash: Kennungen des Servers", () => {
  it("jede Absage hat einen Text, auf Deutsch denselben wie der Server", () => {
    const absagen = [...serverQuelle.matchAll(/new Absage\(\s*"(\w+)",\s*"([^"]+)"/g)];
    expect(absagen).toHaveLength(5);
    for (const [, grund, text] of absagen) expect(t(`iceclash.fehler.${grund}`)).toBe(text);
  });

  it("jedes Item und jedes Emote hat einen Namen", () => {
    const liste = (muster: RegExp): string[] => JSON.parse(muster.exec(kernQuelle)?.[1] ?? "[]");
    const items = liste(/art: (\["anker"[^\]]*\])/);
    const emotes = liste(/!(\["hallo"[^\]]*\])\.includes/);
    expect([items.length, emotes.length]).toEqual([3, 4]);
    expect(items.filter((id) => !hatText(`iceclash.item.${id}`))).toEqual([]);
    expect(emotes.filter((id) => !hatText(`iceclash.emote.${id}`))).toEqual([]);
  });
});
