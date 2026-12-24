import { expect, test } from "bun:test";
import { cities } from "../data/cities";
import { layoutCityLabels } from "../lib/city-labels";

const city = cities.find((item) => item.name === "Dashapura")!;
const point = { city, x: 100, y: 100 };
const bounds = { top: 0, left: 0, bottom: 200, right: 200 };
const measure = (text: string) => ({ width: text.length * 7, height: 16 });

test("uses the historical name at overview and restores both names at close zoom", () => {
  const labels = (zoom: number, width: number) =>
    layoutCityLabels([point], zoom, { ...bounds, right: width }, [], measure);
  expect(labels(4, 200)[0].text).toBe("Dashapura");
  expect(labels(12, 150)[0].text).toBe("Dashapura");
  expect(labels(12, 200)[0].text).toBe("Dashapura (Mandsaur)");
});

test("tries another side before dropping the modern name and hides obstructed text", () => {
  const panel = { ...bounds, left: 105 };
  const wide = { ...bounds, left: -120 };
  const [label] = layoutCityLabels([point], 10, wide, [panel], measure);
  expect(label.text).toBe("Dashapura (Mandsaur)");
  expect(label.dx).toBeLessThan(0);
  expect(layoutCityLabels([point], 10, bounds, [bounds], measure)).toEqual([]);
});

test("keeps names apart and omits redundant modern names", () => {
  const mathura = cities.find((item) => item.name === "Mathura")!;
  const labels = layoutCityLabels(
    [point, { ...point, city: mathura }], 12, bounds, [], measure,
  );
  expect(labels[1].text).toBe("Mathura");
  expect([labels[1].dx, labels[1].dy]).not.toEqual([labels[0].dx, labels[0].dy]);
});

test("omits overview city labels rather than floating them far from their dot", () => {
  const mathura = cities.find((item) => item.name === "Mathura")!;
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
