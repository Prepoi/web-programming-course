import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App";

const fetchMock = vi.fn();

function jsonResponse(data: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => data,
  } as unknown as Response;
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("App", () => {
  it("передаёт код доступа в запросах модулей и попытки", async () => {
    const user = userEvent.setup();

    fetchMock
      .mockResolvedValueOnce(
        jsonResponse({
          sets: [
            { id: "web-basics", title: "Базовый модуль", taskCount: 4 },
            { id: "web-advanced", title: "Повышенный модуль", taskCount: 1 },
          ],
          currentAttemptId: null,
        })
      )
      .mockResolvedValueOnce(
        jsonResponse(
          {
            id: "attempt-1",
            setId: "web-advanced",
            status: "in-progress",
            answers: [],
            tasks: [
              {
                id: "ts-advanced",
                kind: "single-choice",
                topic: "typescript",
                prompt: "Выберите правильный вариант.",
                options: [
                  { id: "a", label: "Верный вариант" },
                  { id: "b", label: "Неверный вариант" },
                ],
              },
            ],
          },
          201
        )
      );

    render(<App />);

    await user.type(screen.getByLabelText("Код доступа"), "DEMO-A6");
    await user.click(screen.getByRole("button", { name: "Подключиться" }));

    expect(
      await screen.findByRole("button", { name: "Повышенный модуль" })
    ).toBeInTheDocument();

    const availableSetsCall = fetchMock.mock.calls[0];
    expect(availableSetsCall[0]).toBe("http://localhost:3001/api/available-sets");
    expect(availableSetsCall[1]).toMatchObject({
      headers: expect.objectContaining({ "X-Access-Code": "DEMO-A6" }),
    });

    await user.click(screen.getByRole("button", { name: "Повышенный модуль" }));

    expect(
      await screen.findByRole("heading", { name: "typescript" })
    ).toBeInTheDocument();

    const createAttemptCall = fetchMock.mock.calls[1];
    expect(createAttemptCall[0]).toBe("http://localhost:3001/api/attempts");
    expect(createAttemptCall[1]).toMatchObject({
      method: "POST",
      headers: expect.objectContaining({ "X-Access-Code": "DEMO-A6" }),
    });
    expect(JSON.parse(String(createAttemptCall[1]?.body))).toEqual({
      setId: "web-advanced",
    });
  });
});
