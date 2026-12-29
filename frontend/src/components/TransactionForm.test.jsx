import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";

const { post, patch } = vi.hoisted(() => ({ post: vi.fn(), patch: vi.fn() }));
vi.mock("../api/client.js", () => ({ api: { post, patch } }));

import TransactionForm from "./TransactionForm.jsx";

const categories = [
  { id: "cat-food", name: "Food & Dining", type: "expense" },
  { id: "cat-salary", name: "Salary", type: "income" },
];
const apiError = (data) => Object.assign(new Error("request failed"), { response: { data } });

function renderForm(props = {}) {
  const onClose = vi.fn();
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  render(
    <MemoryRouter>
      <QueryClientProvider client={client}>
        <TransactionForm categories={categories} onClose={onClose} {...props} />
      </QueryClientProvider>
    </MemoryRouter>,
  );
  return { onClose };
}

async function fillValid(user) {
  await user.type(screen.getByLabelText("Amount (Rs)"), "450.50");
  await user.selectOptions(screen.getByLabelText("Category"), "cat-food");
  await user.type(screen.getByLabelText("Description"), "Lunch");
}

beforeEach(() => {
  post.mockReset();
  patch.mockReset();
});

describe("transaction form", () => {
  it("sends whole paisa, the category id and a Nepal-midnight date", async () => {
    post.mockResolvedValue({ data: {} });
    const user = userEvent.setup();
    const { onClose } = renderForm();
    await fillValid(user);
    await user.click(screen.getByRole("button", { name: "Add transaction" }));

    await waitFor(() => expect(post).toHaveBeenCalledTimes(1));
    const [url, payload] = post.mock.calls[0];
    expect(url).toBe("/transactions");
    expect(payload).toMatchObject({ type: "expense", amountPaisa: 45_050, category: "cat-food", description: "Lunch" });
    expect(payload.date).toMatch(/^\d{4}-\d{2}-\d{2}T00:00:00\+05:45$/);
    expect(payload).not.toHaveProperty("source");
    await waitFor(() => expect(onClose).toHaveBeenCalled());
  });

  it("marks a quick-add draft with its source", async () => {
    post.mockResolvedValue({ data: {} });
    const user = userEvent.setup();
    renderForm({ source: "ai" });
    await fillValid(user);
    await user.click(screen.getByRole("button", { name: "Add transaction" }));
    await waitFor(() => expect(post).toHaveBeenCalled());
    expect(post.mock.calls[0][1].source).toBe("ai");
  });

  it("explains a bad amount and a missing category without calling the server", async () => {
    const user = userEvent.setup();
    renderForm();
    await user.type(screen.getByLabelText("Amount (Rs)"), "abc");
    await user.type(screen.getByLabelText("Description"), "Lunch");
    await user.click(screen.getByRole("button", { name: "Add transaction" }));
    expect(await screen.findByText("Enter an amount like 450 or 450.50")).toBeInTheDocument();
    expect(screen.getByText("Choose a category")).toBeInTheDocument();
    expect(post).not.toHaveBeenCalled();
  });

  it("only offers categories that match the type", async () => {
    const user = userEvent.setup();
    renderForm();
    const names = () => within(screen.getByLabelText("Category")).getAllByRole("option").map((o) => o.textContent);
    expect(names()).toEqual(["Select…", "Food & Dining"]);
    await user.selectOptions(screen.getByLabelText("Type"), "income");
    expect(names()).toEqual(["Select…", "Salary"]);
  });

  it("opens an existing transaction in rupees and saves changes with PATCH", async () => {
    patch.mockResolvedValue({ data: {} });
    const user = userEvent.setup();
    renderForm({
      initial: { id: "t1", type: "expense", amountPaisa: 120_050, category: { id: "cat-food" }, description: "Taxi", date: "2026-12-10T12:00:00+05:45" },
    });
    expect(screen.getByLabelText("Amount (Rs)")).toHaveValue("1200.50");
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(patch).toHaveBeenCalledTimes(1));
    const [url, payload] = patch.mock.calls[0];
    expect(url).toBe("/transactions/t1");
    expect(payload).toMatchObject({ amountPaisa: 120_050, date: "2026-12-10T00:00:00+05:45" });
    expect(post).not.toHaveBeenCalled();
  });

  it("shows a server error, and links to the plans when a limit is reached", async () => {
    post.mockRejectedValue(apiError({ message: "The Free plan allows 100 transactions per month.", code: "PLAN_LIMIT" }));
    const user = userEvent.setup();
    renderForm();
    await fillValid(user);
    await user.click(screen.getByRole("button", { name: "Add transaction" }));
    expect(await screen.findByText(/allows 100 transactions per month/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "See plans" })).toHaveAttribute("href", "/plan");
  });
});