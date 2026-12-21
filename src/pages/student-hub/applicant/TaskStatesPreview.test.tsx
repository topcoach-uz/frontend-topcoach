// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeAll, afterAll, expect, it, vi } from "vitest";
import TaskStatesPreview from "./TaskStatesPreview";

beforeAll(() => {
  // jsdom has no pseudo-element styles for the drawer scrollbar measurement.
  const computedStyle = window.getComputedStyle.bind(window);
  vi.stubGlobal("getComputedStyle", (element: Element) =>
    computedStyle(element),
  );
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
  }));
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
});
afterEach(cleanup);
afterAll(() => vi.unstubAllGlobals());

function preview(state: string) {
  render(
    <MemoryRouter
      initialEntries={["/student-hub/tasks/preview?state=" + state]}
    >
      <TaskStatesPreview />
    </MemoryRouter>,
  );
  expect(screen.getByRole("heading", { name: "Your tasks" })).toBeTruthy();
  expect(
    screen.getByRole("combobox", { name: "Preview scenario" }),
  ).toBeTruthy();
}

it.each([
  ["unified", "Revision requested"],
  ["paired", "Revision requested"],
  ["populated", "Book an IELTS test date"],
  ["personal", "Personal"],
  ["assigned", "View feedback"],
  ["completed", "Request a recommendation letter"],
  ["overdue", "1 overdue"],
  ["filtered", "No matching tasks"],
  ["error", "Try again"],
  ["empty", "Plan your next step"],
])("uses the common page for %s", (state, expected) => {
  preview(state);
  const content = document.querySelector(".tasks-workspace-page")!;
  expect(content.textContent).toContain(expected);
  if (state === "empty") {
    expect(screen.getAllByRole("button", { name: "Add task" })).toHaveLength(1);
    expect(screen.queryByLabelText("Search tasks")).toBeNull();
  }
  if (state === "assigned") expect(screen.queryByRole("checkbox")).toBeNull();
  if (state === "populated")
    expect(content.textContent).not.toContain("In review");
  if (state === "completed")
    expect(screen.getAllByRole("checkbox", { checked: true })).toHaveLength(2);
  if (state === "filtered" || state === "error") {
    fireEvent.click(
      screen.getByRole("button", {
        name: state === "error" ? "Try again" : "View all tasks",
      }),
    );
    expect(screen.getByRole("textbox", { name: "Search tasks" })).toBeTruthy();
  }
});
it("shows only the loader while waiting", () => {
  preview("loading");
  expect(document.querySelector(".tc-loading-block")).toBeTruthy();
  expect(screen.queryByText("Plan your next step")).toBeNull();
});
it.each([
  ["add", "Task title"],
  ["edit", "Save changes"],
  ["submit", "Send for review"],
  ["revision", "Previous submission"],
  ["short-submission", "My initial shortlist"],
  ["long-submission", "I compared course requirements"],
  ["approved", "Your goals are clear"],
])("opens the shared drawer for %s", async (state, expected) => {
  preview(state);
  expect((await screen.findByRole("dialog")).textContent).toContain(expected);
  expect(document.querySelector(".ut-drawer")).toBeTruthy();
});
