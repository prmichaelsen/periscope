import { step } from "../src/keyboard";

describe("step: the keyboard model", () => {
  it("in a down list, Down is next and Up is previous", () => {
    expect(step(0, 5, "ArrowDown", "down")).toBe(1);
    expect(step(3, 5, "ArrowUp", "down")).toBe(2);
  });

  it("in an up list (the sheet), Up is next and Down is previous", () => {
    expect(step(0, 5, "ArrowUp", "up")).toBe(1);
    expect(step(3, 5, "ArrowDown", "up")).toBe(2);
  });

  it("wraps at both ends", () => {
    expect(step(4, 5, "ArrowDown", "down")).toBe(0);
    expect(step(0, 5, "ArrowUp", "down")).toBe(4);
    expect(step(4, 5, "ArrowUp", "up")).toBe(0);
    expect(step(0, 5, "ArrowDown", "up")).toBe(4);
  });

  it("with nothing highlighted, the next key picks the best match and the other the last", () => {
    expect(step(-1, 5, "ArrowDown", "down")).toBe(0);
    expect(step(-1, 5, "ArrowUp", "down")).toBe(4);
    expect(step(-1, 5, "ArrowUp", "up")).toBe(0);
    expect(step(-1, 5, "ArrowDown", "up")).toBe(4);
  });

  it("returns -1 for an empty list", () => {
    expect(step(-1, 0, "ArrowDown", "down")).toBe(-1);
    expect(step(2, 0, "ArrowUp", "up")).toBe(-1);
  });
});
