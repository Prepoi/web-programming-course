import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import ModuleList from "./ModuleList";

describe("ModuleList", () => {
  it("показывает модули и передаёт идентификатор выбранного модуля", async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();

    render(
      <ModuleList
        sets={[
          { id: "web-basics", title: "Базовый модуль", taskCount: 4 },
          { id: "web-advanced", title: "Повышенный модуль", taskCount: 3 },
        ]}
        onSelect={onSelect}
      />
    );

    expect(screen.getByText("Базовый модуль")).toBeInTheDocument();
    expect(screen.getByText("заданий: 4")).toBeInTheDocument();
    expect(screen.getByText("заданий: 3")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Повышенный модуль" }));

    expect(onSelect).toHaveBeenCalledWith("web-advanced");
  });
});
