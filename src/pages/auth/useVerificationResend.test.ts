// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { useVerificationResend } from "./useVerificationResend";

const send = vi.hoisted(() => vi.fn());
vi.mock("src/app/api", () => ({ api: { auth: { resendEmail: send } } }));
afterEach(() => {
  send.mockReset();
  vi.useRealTimers();
});

it.each(["failed", "pending", "accepted"])(
  "shows %s and prevents overlapping requests",
  async (emailStatus) => {
    vi.useFakeTimers();
    send.mockResolvedValue({ data: { emailStatus } });
    const { result, unmount } = renderHook(useVerificationResend);
    await act(async () => {
      await Promise.all([
        result.current.send(" x@y.com "),
        result.current.send("x@y.com"),
      ]);
    });
    expect(result.current.status).toBe(emailStatus);
    expect(result.current.seconds).toBe(60);
    await act(async () => {
      await result.current.send("x@y.com");
    });
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith({ email: "x@y.com" });
    unmount();
  },
);

it("does not claim delivery for legacy or interrupted requests", async () => {
  send
    .mockResolvedValueOnce({ data: {} })
    .mockRejectedValueOnce(new Error("offline"));
  for (const expected of ["pending", "unknown"]) {
    const { result, unmount } = renderHook(useVerificationResend);
    await act(async () => {
      await result.current.send("x@y.com");
    });
    expect(result.current.status).toBe(expected);
    unmount();
  }
});
