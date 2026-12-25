import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT,
  PAPERS,
  STOCKS,
  LIMITS,
  checkDeck,
  parseJSON,
  parseTSV,
  exportTSV,
  geometry,
  position,
  pageCount,
  slots,
  cardId,
  reorder,
  safeCard,
} from "../src/core.mjs";
import { makeDemo, WORDS } from "../src/locale.mjs";
import {
  printableHTML,
  makePage,
  escapeHTML,
  START_SIZES,
} from "../src/print.mjs";
const demo = () => makeDemo("en");
const near = (a, b, tol = 1e-7) =>
  assert.ok(Math.abs(a - b) < tol, `${a} vs ${b}`);
for (const lang of ["en", "ru"]) {
  test(lang + " sample checks and JSON roundtrip", () => {
    const d = makeDemo(lang);
    assert.deepEqual(checkDeck(d), d);
    assert.deepEqual(parseJSON(JSON.stringify(d)), d);
  });
  test(lang + " sample plain TSV roundtrip", () => {
    const d = makeDemo(lang);
    assert.deepEqual(parseTSV(exportTSV(d)), d.cards);
  });
}
test("both locales have exactly matching keys", () =>
  assert.deepEqual(Object.keys(WORDS.en).sort(), Object.keys(WORDS.ru).sort()));
test("special quoted fields and multilingual characters roundtrip", () => {
  const d = demo();
  d.cards = [
    {
      id: "c1",
      front: "Скажи «привет»",
      back: 'Line\twith "quotes"\nand ☺',
      tag: "Цвет",
    },
  ];
  assert.deepEqual(parseTSV(exportTSV(d)), d.cards);
});
test("UTF-8 BOM, blank lines, optional header and missing optional topic", () =>
  assert.deepEqual(parseTSV("\ufefffront\tback\r\n\r\n A \t B\n\r\n"), [
    { id: "c1", front: "A", back: "B", tag: "" },
  ]));
test("plain TSV and spreadsheet-safe text are distinct", () => {
  const d = demo();
  d.cards = [{ id: "c1", front: "=literal", back: "-42", tag: "@note" }];
  assert.match(exportTSV(d), /=literal\t-42\t@note/);
  assert.match(
    exportTSV(d, { spreadsheetSafe: true }),
    /'=literal\t'-42\t'@note/,
  );
  assert.equal(d.cards[0].front, "=literal");
});
for (const [input, msg] of [
  ["", "count"],
  ["front\tback\ttag", "count"],
  ["single column", "columns"],
  ["a\tb\tc\td", "columns"],
  ["a\t", "required"],
  ['a\t"unclosed', "quote"],
  ['bad"here\tx', "quote"],
  ['"closed"junk\tx', "quote"],
  ["a\twith\x03control", "control"],
  ["a".repeat(151) + "\tb", "length-front"],
  ["a\tb\n".repeat(181), "count"],
  ["x".repeat(LIMITS.bytes + 1), "size"],
])
  test("reject invalid TSV: " + msg + " " + input.slice(0, 8), () =>
    assert.throws(() => parseTSV(input), new RegExp(msg)),
  );
for (const [name, mutate] of [
  ["unknown project key", (d) => (d.secret = "no")],
  ["wrong version", (d) => (d.version = "1")],
  ["missing layout", (d) => delete d.layout],
  ["nested paper value", (d) => (d.layout.paper = ["A4"])],
  ["bad stock", (d) => (d.layout.stock = "__proto__")],
  ["invalid range", (d) => (d.layout.margin = 3)],
  ["fractional gutter", (d) => (d.layout.gutter = 1.5)],
  ["invalid switch", (d) => (d.layout.marks = "true")],
  ["unknown side", (d) => (d.layout.flip = "whatever")],
  ["hidden field", (d) => (d.cards[0].extra = "no")],
  ["blank side", (d) => (d.cards[0].front = " ")],
  ["bad id", (d) => (d.cards[0].id = "1 x")],
  ["duplicate id", (d) => (d.cards[0].id = d.cards[1].id)],
  ["zero cards", (d) => (d.cards = [])],
  ["long deck title", (d) => (d.title = "a".repeat(73))],
])
  test("reject project: " + name, () => {
    const d = demo();
    mutate(d);
    assert.throws(() => checkDeck(d));
  });
test("bounded JSON and invalid parse", () => {
  assert.throws(() => parseJSON("not json"), /json/);
  assert.throws(() => parseJSON("Ж".repeat(270000)), /size/);
});
test("maximum deck fits canonical UTF-8 size budget or refuses oversized files", () => {
  const d = demo();
  d.cards = Array.from({ length: 180 }, (_, i) => ({
    id: "c" + (i + 1),
    front: "Ж".repeat(150),
    back: "Ж".repeat(500),
    tag: "я".repeat(32),
  }));
  assert.equal(parseJSON(JSON.stringify(d)).cards.length, 180);
});
test("every settings combination respects the minimum margin and stock size", () => {
  for (const paper of Object.keys(PAPERS))
    for (const stock of Object.keys(STOCKS))
      for (let margin = 5; margin <= 22; margin++)
        for (let gutter = 0; gutter <= 8; gutter++) {
          const g = geometry({ ...DEFAULT, paper, stock, margin, gutter });
          assert.ok(g.per >= 1);
          assert.ok(g.x0 + 1e-7 >= margin && g.y0 + 1e-7 >= margin);
          const a = position(g, 0, "front", "long"),
            z = position(g, g.per - 1, "front", "long");
          near(a.x, g.width - z.x - g.cw);
          near(a.y, g.height - z.y - g.ch);
        }
});
for (const paper of Object.keys(PAPERS))
  for (const stock of Object.keys(STOCKS))
    for (const flip of ["long", "short"]) {
      test("mirror " + [paper, stock, flip].join(" / "), () => {
        const g = geometry({ ...DEFAULT, paper, stock, flip });
        const taken = new Set();
        for (let i = 0; i < g.per; i++) {
          const a = position(g, i, "front", flip),
            b = position(g, i, "back", flip);
          taken.add(b.row + "," + b.col);
          near(b.x, flip === "long" ? g.width - a.x - g.cw : a.x);
          near(b.y, flip === "short" ? g.height - a.y - g.ch : a.y);
        }
        assert.equal(taken.size, g.per);
      });
    }
test("partial sheet remains in mirrored physical slot", () => {
  const d = demo();
  assert.equal(pageCount(d), 2);
  const f = slots(d, 1, "front"),
    b = slots(d, 1, "back");
  assert.equal(f.length, 1);
  assert.equal(f[0].card.id, b[0].card.id);
  assert.equal(f[0].col, 0);
  assert.equal(b[0].col, 1);
});
test("invalid indices fail rather than print blank sheets", () => {
  const d = demo(),
    g = geometry(d.layout);
  for (const n of [-1, 2, 1.1]) assert.throws(() => slots(d, n, "front"));
  for (const n of [-1, g.per, NaN])
    assert.throws(() => position(g, n, "front", "long"));
  assert.throws(() => position(g, 0, "odd", "long"));
});
test("edits use stable IDs and reordering is nonmutating", () => {
  const d = demo(),
    x = d.cards;
  assert.equal(cardId(x), "c10");
  assert.equal(cardId(x.slice(1)), "c1");
  assert.equal(reorder(x, 1, -1)[0].id, "c2");
  assert.equal(x[0].id, "c1");
  assert.throws(() => reorder(x, 10, -1));
});
test("print document contains only escaped text and fixed/inert markup", () => {
  const d = demo();
  d.title = "A </title> & B";
  d.cards[0].front = 'Literal </script> & "quotes" <b>text</b>';
  d.cards[0].tag = "<ink>";
  const s = printableHTML(d, "en");
  assert.ok(s.includes(escapeHTML(d.cards[0].front)));
  assert.ok(s.includes("&lt;ink&gt;"));
  assert.ok(s.includes("script-src 'none'"));
  assert.ok(s.includes("form-action 'none'"));
  assert.doesNotMatch(s, /<script\b|<form\b|\s(?:src|href|action)=/i);
  assert.equal((s.match(/class="press-page"/g) || []).length, 4);
});
test("minimum body font is ordinary legible 10.5pt or greater", () => {
  assert.ok(Math.min(...START_SIZES.front, ...START_SIZES.back) >= 10.5);
});
test("unsafe size options cannot enter print CSS", () => {
  const d = demo(),
    s = makePage(
      d,
      0,
      "front",
      "en",
      new Map([["c1:front", { pt: "3pt;color:red" }]]),
    );
  assert.ok(!s.includes("color:red"));
});
test("schema importer drops no hidden user fields", () => {
  assert.throws(() =>
    safeCard({ id: "c1", front: "Q", back: "A", token: "example" }),
  );
});
