import { describe, expect, it } from "vitest";
import { errorInfo } from "./errors.js";

const apiError = (data) => Object.assign(new Error("request failed"), { response: { data } });

describe("errorInfo", () => {
  it("explains a network failure in plain words", () => {
    expect(errorInfo(new Error("Network Error")).message).toMatch(/Cannot reach the server/);
  });

  it("maps server validation errors to fields", () => {
    const info = errorInfo(apiError({ message: "Validation failed", errors: [{ path: "email", message: "Invalid email format" }], code: "X" }));
    expect(info).toEqual({ message: "Validation failed", fields: { email: "Invalid email format" }, code: "X" });
  });

  it("has a fallback when the server gives no message", () => {
    expect(errorInfo(apiError({})).message).toBe("Something went wrong");
  });
});