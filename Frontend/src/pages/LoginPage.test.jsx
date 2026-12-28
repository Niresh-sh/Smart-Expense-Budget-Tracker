import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";

const { login, post } = vi.hoisted(() => ({ login: vi.fn(), post: vi.fn() }));
vi.mock("../context/useAuth.js", () => ({ useAuth: () => ({ login }) }));
vi.mock("../api/client.js", () => ({ api: { post } }));

import LoginPage from "./LoginPage.jsx";

const apiError = (data) => Object.assign(new Error("request failed"), { response: { data } });

function renderPage() {
  return render(
    <MemoryRouter initialEntries={["/login"]}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/dashboard" element={<div>Dashboard page</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

async function fillAndSubmit(user) {
  await user.type(screen.getByLabelText("Email"), "a@b.com");
  await user.type(screen.getByLabelText("Password"), "Secret#123");
  await user.click(screen.getByRole("button", { name: "Log in" }));
}

beforeEach(() => {
  login.mockReset();
  post.mockReset();
});

describe("login page", () => {
  it("signs in and opens the dashboard", async () => {
    login.mockResolvedValue();
    const user = userEvent.setup();
    renderPage();
    await fillAndSubmit(user);
    expect(login).toHaveBeenCalledWith("a@b.com", "Secret#123");
    expect(await screen.findByText("Dashboard page")).toBeInTheDocument();
  });

  it("shows the server's message when the password is wrong", async () => {
    login.mockRejectedValue(apiError({ message: "Invalid email or password" }));
    const user = userEvent.setup();
    renderPage();
    await fillAndSubmit(user);
    expect(await screen.findByText("Invalid email or password")).toBeInTheDocument();
    expect(screen.queryByText("Dashboard page")).not.toBeInTheDocument();
  });

  it("says so when the server cannot be reached", async () => {
    login.mockRejectedValue(new Error("Network Error"));
    const user = userEvent.setup();
    renderPage();
    await fillAndSubmit(user);
    expect(await screen.findByText(/Cannot reach the server/)).toBeInTheDocument();
  });

  it("offers to resend the verification link", async () => {
    login.mockRejectedValue(apiError({ message: "Please verify your email first", code: "EMAIL_NOT_VERIFIED" }));
    post.mockResolvedValue({ data: {} });
    const user = userEvent.setup();
    renderPage();
    await fillAndSubmit(user);
    await user.click(await screen.findByRole("button", { name: /resend link/i }));
    expect(post).toHaveBeenCalledWith("/auth/resend-verification", { email: "a@b.com" });
    expect(await screen.findByText(/sent a new link/i)).toBeInTheDocument();
  });

  it("disables the button while waiting, so it cannot be double-submitted", async () => {
    login.mockReturnValue(new Promise(() => {})); // never finishes
    const user = userEvent.setup();
    renderPage();
    await fillAndSubmit(user);
    expect(await screen.findByRole("button", { name: "Please wait…" })).toBeDisabled();
    expect(login).toHaveBeenCalledTimes(1);
  });
});