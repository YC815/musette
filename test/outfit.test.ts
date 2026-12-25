import { describe, expect, it } from "vitest";
import { lookKey } from "../lib/look-key";
import { groupLooks, lookFor, photoFor, visibleItems } from "../lib/outfit";
import { itemSchema, lookSchema, type Slot, type View } from "../lib/schema";

const item = (id: string, slot: Slot, views: View[] = ["front", "back"]) =>
  itemSchema.parse({ id, slot, brand: null, name: null, label: id, addedAt: "", photos: views.map((v) => ({ view: v, file: v, original: `${v}.heic` })) });
const ids = (xs: { id: string }[]) => xs.map((x) => x.id);

describe("visibleItems", () => {
  it("風衣遮住車衣、底層、背心、袖套，但不遮車褲", () => {
    expect(ids(visibleItems([item("j", "jersey"), item("b", "baselayer"), item("v", "vest"), item("a", "armwarmers"), item("k", "jacket"), item("p", "bottoms")]))).toEqual(["k", "p"]);
  });
  it("背心不遮車衣", () => {
    expect(ids(visibleItems([item("j", "jersey"), item("v", "vest")]))).toEqual(["v", "j"]);
  });
  it("選取順序不影響結果", () => {
    const a = [item("j", "jersey"), item("s", "socks"), item("h", "helmet")];
    expect(visibleItems(a)).toEqual(visibleItems([...a].reverse()));
  });
});

it("照片跟著姿勢方向走，沒有就退回正面", () => {
  expect(photoFor(item("j", "jersey"), "stand-back").file).toBe("back");
  expect(photoFor(item("p", "bottoms", ["back", "front", "side"]), "ride-side").file).toBe("side");
  expect(photoFor(item("p", "bottoms", ["back", "front"]), "ride-side").file).toBe("front");
  expect(photoFor(item("s", "socks", ["front"]), "stand-back").file).toBe("front");
});

it("任何會影響畫面的輸入改變，快取鍵就不同", () => {
  const base = { pose: "stand-front" as const, model: "m", prompt: "p", figureHash: "f", refHashes: ["a", "b"] };
  expect(lookKey(base)).toBe(lookKey({ ...base }));
  for (const change of [{ pose: "ride-side" as const }, { model: "n" }, { prompt: "q" }, { figureHash: "g" }, { refHashes: ["a", "c"] }])
    expect(lookKey({ ...base, ...change })).not.toBe(lookKey(base));
});

describe("groupLooks", () => {
  const closet = [item("j", "jersey"), item("k", "jacket"), item("p", "bottoms"), item("b", "baselayer"), item("j2", "jersey")];
  const look = (key: string, outfits: string[][], pose = "stand-front") => lookSchema.parse({ key, pose, itemIds: outfits[0], outfits, model: "", costUsd: null, createdAt: "" });

  it("有穿和沒穿外套是同一套的兩個版本，沒穿的在前", () => {
    const groups = groupLooks([look("1", [["k", "j", "p"]]), look("2", [["j", "p", "b"]]), look("3", [["j", "p"]], "stand-back")], closet);
    expect(groups).toHaveLength(1);
    expect(groups[0].versions.map((v) => ids(v.outer))).toEqual([[], ["k"]]);
    expect(Object.keys(groups[0].versions[0].looks)).toEqual(["stand-front", "stand-back"]);
  });
  it("外套下面的車衣不同就是不同套，同一張圖兩邊都有", () => {
    expect(groupLooks([look("1", [["k", "j", "p"], ["k", "j2", "p"]])], closet)).toHaveLength(2);
  });
  it("風衣整件遮住時，圖自動收進只差內搭的另一套；背心不會", () => {
    const v = item("v", "vest");
    const jacket = { ...look("1", [["k", "j", "p"]]), itemIds: ["k", "p"] };
    const vest = { ...look("2", [["v", "j", "p"]]), itemIds: ["v", "j", "p"] };
    const other = groupLooks([jacket, vest, look("3", [["j2", "p"]])], [...closet, v]).find((g) => g.key === "j2,p")!;
    expect(other.versions.map((x) => ids(x.outer))).toEqual([[], ["k"]]);
  });
  it("舊圖沒有 outfits 也能分組", () => {
    expect(groupLooks([{ ...look("1", [["j", "p"]]), outfits: [] }], closet)).toHaveLength(1);
  });
});

describe("lookFor", () => {
  const look = (key: string, itemIds: string[], pose = "stand-front") => lookSchema.parse({ key, pose, itemIds, model: "", costUsd: null, createdAt: "" });
  const [j, k, p, s] = [item("j", "jersey"), item("k", "jacket"), item("p", "bottoms"), item("s", "socks")];

  it("要完全一樣才算試過；正面優先，沒有正面就用別的角度", () => {
    const back = look("back", ["j", "p"], "stand-back");
    expect(lookFor([p, j], [back, look("front", ["j", "p"])])?.key).toBe("front");
    expect(lookFor([j, p], [back])?.key).toBe("back");
    expect(lookFor([j, p, s], [back])).toBeNull();
  });
  it("風衣遮住的車衣不同，看起來一樣，可以用同一張", () => {
    expect(lookFor([k, j, p], [look("1", ["k", "p"])])?.key).toBe("1");
  });
});
