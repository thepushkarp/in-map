import { expect, test } from "bun:test";
import { cities } from "../data/cities";
import { ANCIENT_REGIONS } from "../data/regions";
import { classifyCityDotVisibility, layoutCityLabels } from "../lib/city-labels";
import { rectsOverlap } from "../lib/hits";

const city = cities.find((item) => item.name === "Daśapura")!;
const point = { city, x: 100, y: 100 };
const bounds = { top: 0, left: 0, bottom: 200, right: 200 };
const measure = (text: string) => ({ width: text.length * 7, height: 16 });

test("assigns capital tier exclusively to Pataliputra first and exports ancient regions", () => {
  expect(cities[0]?.name).toBe("Pāṭaliputra");
  expect(cities[0]?.tier).toBe("capital");
  expect(cities.slice(1).every((c) => c.tier !== "capital")).toBe(true);
  expect(cities.slice(1, 10).every((c) => c.tier === "major")).toBe(true);
  expect(cities.length).toBe(43);
  expect(new Set(cities.map((c) => c.name)).size).toBe(cities.length);
  // Regional centres follow every capital/major city so the first tiers keep label priority.
  const firstRegional = cities.findIndex((c) => c.tier === "regional");
  expect(cities.slice(firstRegional).every((c) => c.tier === "regional")).toBe(true);

  expect(ANCIENT_REGIONS.map((r) => r.name)).toEqual([
    "MAGADHA",
    "MĀLAVA",
    "SAURĀṢṬRA",
    "VAṄGA",
    "DAKṢIṆĀPATHA",
    "HIMĀLAYA",
    "HINDU KUSH",
    "VINDHYA",
    "ARĀVALLĪ",
    "WESTERN GHATS",
  ]);
  for (const region of ANCIENT_REGIONS) {
    expect(region.minZoom).toBe(3.4);
    expect(region.maxZoom).toBe(5.9);
  }
});

test("uses the historical name at overview and restores both names at close zoom", () => {
  const labels = (zoom: number, width: number) =>
    layoutCityLabels([point], zoom, { ...bounds, right: width }, [], measure);
  expect(labels(4, 200)[0].text).toBe("Daśapura");
  expect(labels(12, 150)[0].text).toBe("Daśapura");
  expect(labels(12, 200)[0].text).toBe("Daśapura (Mandsaur)");
});

test("tries another side before dropping the modern name and hides obstructed text", () => {
  const panel = { ...bounds, left: 105 };
  const wide = { ...bounds, left: -120 };
  const [label] = layoutCityLabels([point], 10, wide, [panel], measure);
  expect(label.text).toBe("Daśapura (Mandsaur)");
  expect(label.dx).toBeLessThan(0);
  expect(layoutCityLabels([point], 10, bounds, [bounds], measure)).toEqual([]);
});

test("keeps names apart, returns bounding boxes, and omits redundant modern names", () => {
  const mathura = cities.find((item) => item.name === "Mathurā")!;
  const labels = layoutCityLabels(
    [point, { ...point, city: mathura }], 12, bounds, [], measure,
  );
  expect(labels[1].text).toBe("Mathurā");
  expect([labels[1].dx, labels[1].dy]).not.toEqual([labels[0].dx, labels[0].dy]);
  expect(rectsOverlap(labels[0].box, labels[1].box)).toBe(false);
});

test("omits overview city labels rather than floating them far from their dot", () => {
  const mathura = cities.find((item) => item.name === "Mathurā")!;
  const crowded = [{ left: 82, right: 118, top: 82, bottom: 118 }];
  const placed = layoutCityLabels(
    [{ city: mathura, x: 100, y: 100 }],
    4,
    { left: 0, right: 200, top: 0, bottom: 200 },
    crowded,
    measure,
  );
  expect(placed).toEqual([]);
});

test("keeps Pataliputra labelled at overview zoom when co-located with Kumrahar", () => {
  const pataliputra = cities.find((item) => item.name === "Pāṭaliputra")!;
  // Kumrahar sits directly on top of Pataliputra (d = 0) with a wide overview obstacle box.
  const kumraharObstacle = {
    x: 200,
    y: 200,
    box: { left: 170, right: 230, top: 170, bottom: 230 },
  };
  // A nearby non-co-located site (30px east) should still be respected.
  const nearbyEastObstacle = {
    x: 230,
    y: 200,
    box: { left: 215, right: 245, top: 185, bottom: 215 },
  };
  const dotBox = { left: 190, right: 210, top: 190, bottom: 210 };

  const placed = layoutCityLabels(
    [{ city: pataliputra, x: 200, y: 200 }],
    4.2,
    { left: 0, right: 400, top: 0, bottom: 400 },
    [dotBox],
    measure,
    { siteObstacles: [kumraharObstacle, nearbyEastObstacle] },
  );

  expect(placed).toHaveLength(1);
  expect(placed[0]?.city.name).toBe("Pāṭaliputra");
  expect(placed[0]?.text).toBe("Pāṭaliputra");
  // Cleared the city's own dot box and the non-co-located eastern site obstacle.
  expect(rectsOverlap(placed[0]!.box, dotBox)).toBe(false);
  expect(rectsOverlap(placed[0]!.box, nearbyEastObstacle.box)).toBe(false);
});

test("falls back to diagonal compass offsets when all four cardinal directions are blocked", () => {
  const ujjayini = cities.find((item) => item.name === "Ujjayinī")!;
  const blockers = [
    { left: 208, right: 235, top: 192, bottom: 208 }, // E
    { left: 165, right: 192, top: 192, bottom: 208 }, // W
    { left: 192, right: 208, top: 165, bottom: 192 }, // N
    { left: 192, right: 208, top: 208, bottom: 235 }, // S
  ];

  const placed = layoutCityLabels(
    [{ city: ujjayini, x: 200, y: 200 }],
    4.5,
    { left: 0, right: 400, top: 0, bottom: 400 },
    blockers,
    measure,
  );

  expect(placed).toHaveLength(1);
  expect(placed[0]!.dx).not.toBe(0);
  expect(placed[0]!.dy).not.toBe(0);
  for (const blocker of blockers) {
    expect(rectsOverlap(placed[0]!.box, blocker)).toBe(false);
  }
});

test("keeps primary Gupta cities like Ujjayini labelled over soft icon obstacles while still rejecting hard obstacles", () => {
  const ujjayini = cities.find((item) => item.name === "Ujjayinī")!;
  const softRing = [{ left: 120, right: 280, top: 150, bottom: 250 }];

  const placedWithSoft = layoutCityLabels(
    [{ city: ujjayini, x: 200, y: 200 }],
    4.3,
    { left: 0, right: 400, top: 0, bottom: 400 },
    [],
    measure,
    { softObstacles: softRing },
  );
  expect(placedWithSoft).toHaveLength(1);
  expect(placedWithSoft[0]!.city.name).toBe("Ujjayinī");

  // Hard obstacles still reject placement completely.
  const placedWithHard = layoutCityLabels(
    [{ city: ujjayini, x: 200, y: 200 }],
    4.3,
    { left: 0, right: 400, top: 0, bottom: 400 },
    softRing,
    measure,
  );
  expect(placedWithHard).toEqual([]);
});

test("suppresses colliding city dots (including capital) at overview while preserving unobstructed and close-zoom dots", () => {
  const pataliputra = cities.find((item) => item.name === "Pāṭaliputra")!;
  const dashapura = cities.find((item) => item.name === "Daśapura")!;
  const mathura = cities.find((item) => item.name === "Mathurā")!;
  const ujjayini = cities.find((item) => item.name === "Ujjayinī")!;

  const pts = [
    { city: pataliputra, x: 100, y: 100 },
    { city: dashapura, x: 200, y: 100 },
    { city: mathura, x: 300, y: 100 },
    { city: ujjayini, x: 400, y: 100 },
  ];
  // Cluster seals overlap Pataliputra, Dashapura, and Mathura; Ujjayini is in clear space.
  const clusterObstacles = [
    { left: 85, right: 115, top: 85, bottom: 115 },
    { left: 185, right: 215, top: 85, bottom: 115 },
    { left: 285, right: 315, top: 85, bottom: 115 },
  ];
  // Pataliputra and Mathura have placed labels; Dashapura does not.
  const placedLabels = [
    {
      city: pataliputra,
      text: "Pāṭaliputra",
      dx: 0,
      dy: -24,
      box: { left: 60, right: 140, top: 68, bottom: 84 },
    },
    {
      city: mathura,
      text: "Mathurā",
      dx: 30,
      dy: 0,
      box: { left: 310, right: 360, top: 92, bottom: 108 },
    },
  ];

  const overview = classifyCityDotVisibility(pts, placedLabels, clusterObstacles, 4.3);
  expect(overview["Pāṭaliputra"]).toBe("dot-hidden");
  expect(overview["Daśapura"]).toBe("hidden");
  expect(overview["Mathurā"]).toBe("dot-hidden");
  expect(overview["Ujjayinī"]).toBe("visible");

  // Unobstructed capital dot stays visible at overview zoom.
  const clearCapital = classifyCityDotVisibility(pts, placedLabels, clusterObstacles.slice(1), 4.3);
  expect(clearCapital["Pāṭaliputra"]).toBe("visible");

  // At close zoom (z >= 6.5), all city dots stay visible.
  const closeZoom = classifyCityDotVisibility(pts, placedLabels, clusterObstacles, 7.0);
  expect(closeZoom["Pāṭaliputra"]).toBe("visible");
  expect(closeZoom["Daśapura"]).toBe("visible");
  expect(closeZoom["Mathurā"]).toBe("visible");
  expect(closeZoom["Ujjayinī"]).toBe("visible");
});
