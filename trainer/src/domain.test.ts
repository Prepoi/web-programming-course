import { describe, expect, it } from "vitest";
import type { ShortTextTask } from "./domain";
import { isAnswerFilled } from "./domain";

const task: ShortTextTask = {
  id: "react-1",
  kind: "short-text",
  topic: "react",
  prompt: "Объясните разницу между props и state.",
};

describe("isAnswerFilled", () => {
  it("не считает строку из пробелов заполненным ответом", () => {
    expect(
      isAnswerFilled(task, {
        taskId: "react-1",
        kind: "short-text",
        text: "   ",
      })
    ).toBe(false);

    expect(
      isAnswerFilled(task, {
        taskId: "react-1",
        kind: "short-text",
        text: "Props приходят снаружи, состояние хранится внутри.",
      })
    ).toBe(true);
  });
});
