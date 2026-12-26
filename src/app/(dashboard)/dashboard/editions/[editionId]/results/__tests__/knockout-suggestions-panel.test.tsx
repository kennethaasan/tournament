import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, describe, expect, test, vi } from "vitest";
import { KnockoutSuggestionsPanel } from "../knockout-suggestions-panel";
import type { Match } from "../results-types";

function match(id: string, overrides: Partial<Match>): Match {
  return {
    id,
    edition_id: "edition-1",
    status: "scheduled",
    kickoff_at: "2026-12-30T13:45:00.000Z",
    home_entry_id: null,
    away_entry_id: null,
    home_score: { regulation: 0 },
    away_score: { regulation: 0 },
    ...overrides,
  };
}

function groupResult(
  group: string,
  home: number,
  away: number,
  status: Match["status"] = "finalized",
): Match {
  return match(`group-${group}`, {
    group_id: `group-${group}`,
    group_code: group,
    status,
    home_entry_id: `${group}1`,
    home_entry_name: `${group}-lag 1`,
    away_entry_id: `${group}2`,
    away_entry_name: `${group}-lag 2`,
    home_score: { regulation: home },
    away_score: { regulation: away },
  });
}

const QUARTERFINALS = [
  match("kf1", {
    code: "Kvartfinale 1",
    venue_name: "1",
    home_label: "Vinner gruppe A",
    away_label: "Toer gruppe B",
  }),
  match("kf2", {
    code: "Kvartfinale 2",
    venue_name: "2",
    home_label: "Vinner gruppe B",
    away_label: "Toer gruppe A",
  }),
];

function renderPanel(
  matches: Match[],
  options: { refreshed?: boolean; saved?: boolean } = {},
) {
  const onRefresh = vi.fn(async () => options.refreshed ?? true);
  const onApply = vi.fn(async () => options.saved ?? true);
  render(
    <KnockoutSuggestionsPanel
      matches={matches}
      onRefresh={onRefresh}
      onApply={onApply}
    />,
  );
  return { onRefresh, onApply };
}

async function openDialog() {
  fireEvent.click(screen.getByRole("button", { name: "Foreslå lag" }));
  return within(await screen.findByRole("dialog"));
}

afterEach(cleanup);

describe("KnockoutSuggestionsPanel", () => {
  test("suggests teams and saves nothing before it is confirmed", async () => {
    const { onRefresh, onApply } = renderPanel([
      groupResult("A", 1, 0),
      groupResult("B", 0, 2),
      ...QUARTERFINALS,
    ]);

    screen.getByText("4 av 4 åpne plasser kan fylles ut nå.");
    const dialog = await openDialog();
    dialog.getByText("Kvartfinale 1 · 14:45 · bane 1");
    dialog.getByText("A-lag 1");
    expect(onRefresh).toHaveBeenCalledTimes(1);
    expect(onApply).not.toHaveBeenCalled();

    fireEvent.click(
      await dialog.findByRole("button", { name: "Sett inn 4 lag" }),
    );

    await waitFor(() =>
      expect(onApply).toHaveBeenCalledWith([
        {
          matchId: "kf1",
          payload: { home_entry_id: "A1", away_entry_id: "B1" },
        },
        {
          matchId: "kf2",
          payload: { home_entry_id: "B2", away_entry_id: "A2" },
        },
      ]),
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  test("lists matches with the same kickoff by code", async () => {
    renderPanel([groupResult("A", 1, 0), ...[...QUARTERFINALS].reverse()]);

    const dialog = await openDialog();
    expect(
      dialog.getAllByText(/^Kvartfinale/).map((heading) => heading.textContent),
    ).toEqual([
      "Kvartfinale 1 · 14:45 · bane 1",
      "Kvartfinale 2 · 14:45 · bane 2",
    ]);
  });

  test("fills only the groups that are finished", async () => {
    const { onApply } = renderPanel([
      groupResult("A", 1, 0),
      groupResult("B", 0, 0, "in_progress"),
      ...QUARTERFINALS,
    ]);

    const dialog = await openDialog();
    expect(dialog.getAllByText("Venter på 1 kamp i gruppe B")).toHaveLength(2);
    fireEvent.click(
      await dialog.findByRole("button", { name: "Sett inn 2 lag" }),
    );

    await waitFor(() =>
      expect(onApply).toHaveBeenCalledWith([
        { matchId: "kf1", payload: { home_entry_id: "A1" } },
        { matchId: "kf2", payload: { away_entry_id: "A2" } },
      ]),
    );
  });

  test("requires a draw for level teams and rejects the same team twice", async () => {
    const { onApply } = renderPanel([
      groupResult("A", 1, 1),
      groupResult("B", 2, 0),
      ...QUARTERFINALS,
    ]);

    const dialog = await openDialog();
    await dialog.findByRole("button", { name: "Sett inn 2 lag" });

    const [winner, runnerUp] = dialog.getAllByRole("combobox");
    if (!winner || !runnerUp) {
      throw new Error("Expected a choice for both group A slots");
    }
    fireEvent.change(winner, { target: { value: "A2" } });
    fireEvent.change(runnerUp, { target: { value: "A2" } });

    expect(dialog.getByRole("alert").textContent).toContain(
      "A-lag 2 står på to plasser",
    );
    const save = dialog.getByRole<HTMLButtonElement>("button", {
      name: "Sett inn 4 lag",
    });
    expect(save.disabled).toBe(true);

    fireEvent.change(runnerUp, { target: { value: "A1" } });
    expect(save.disabled).toBe(false);
    fireEvent.click(save);

    await waitFor(() =>
      expect(onApply).toHaveBeenCalledWith([
        {
          matchId: "kf1",
          payload: { home_entry_id: "A2", away_entry_id: "B2" },
        },
        {
          matchId: "kf2",
          payload: { home_entry_id: "B1", away_entry_id: "A1" },
        },
      ]),
    );
  });

  test("allows the same group position in several matches", async () => {
    const { onApply } = renderPanel([
      groupResult("A", 1, 1),
      match("f1", { code: "Finalespill 1", home_label: "Vinner gruppe A" }),
      match("f2", { code: "Finalespill 2", home_label: "Vinner gruppe A" }),
    ]);

    const dialog = await openDialog();
    const [draw] = dialog.getAllByRole("combobox");
    if (!draw) {
      throw new Error("Expected a choice for the group winner");
    }
    fireEvent.change(draw, { target: { value: "A2" } });
    expect(dialog.queryByRole("alert")).toBeNull();
    fireEvent.click(
      await dialog.findByRole("button", { name: "Sett inn 2 lag" }),
    );

    await waitFor(() =>
      expect(onApply).toHaveBeenCalledWith([
        { matchId: "f1", payload: { home_entry_id: "A2" } },
        { matchId: "f2", payload: { home_entry_id: "A2" } },
      ]),
    );
  });

  test("rejects a team that already plays from another position", async () => {
    renderPanel([
      groupResult("A", 1, 1),
      match("kf1", {
        code: "Kvartfinale 1",
        status: "in_progress",
        home_label: "Vinner gruppe A",
        home_entry_id: "A1",
        home_entry_name: "A-lag 1",
      }),
      match("kf2", { code: "Kvartfinale 2", away_label: "Toer gruppe A" }),
    ]);

    const dialog = await openDialog();
    expect(dialog.queryByText(/Kvartfinale 1/)).toBeNull();
    fireEvent.change(dialog.getByRole("combobox"), {
      target: { value: "A1" },
    });

    expect(dialog.getByRole("alert").textContent).toContain(
      "A-lag 1 står på to plasser",
    );
  });

  test("lets a team that is placed twice be corrected", async () => {
    const placedTwice = {
      home_entry_id: "A1",
      home_entry_name: "A-lag 1",
    };
    const { onApply } = renderPanel([
      groupResult("A", 1, 1),
      groupResult("B", 1, 0),
      match("kf1", {
        code: "Kvartfinale 1",
        home_label: "Vinner gruppe A",
        away_label: "Toer gruppe B",
        ...placedTwice,
      }),
      match("kf2", {
        code: "Kvartfinale 2",
        home_label: "Toer gruppe A",
        ...placedTwice,
      }),
    ]);

    const dialog = await openDialog();
    const save = await dialog.findByRole<HTMLButtonElement>("button", {
      name: "Sett inn 1 lag",
    });
    expect(save.disabled).toBe(false);

    const [, runnerUp] = dialog.getAllByRole("combobox");
    if (!runnerUp) {
      throw new Error("Expected a choice for both group A slots");
    }
    fireEvent.change(runnerUp, { target: { value: "A2" } });
    fireEvent.click(dialog.getByRole("button", { name: "Sett inn 2 lag" }));

    await waitFor(() =>
      expect(onApply).toHaveBeenCalledWith([
        { matchId: "kf1", payload: { away_entry_id: "B2" } },
        { matchId: "kf2", payload: { home_entry_id: "A2" } },
      ]),
    );
  });

  test("replaces a team only when it is chosen", async () => {
    const { onApply } = renderPanel([
      groupResult("A", 0, 1),
      match("kf1", {
        code: "Kvartfinale 1",
        home_label: "Vinner gruppe A",
        home_entry_id: "A1",
        home_entry_name: "A-lag 1",
      }),
    ]);

    screen.getByText("1 plass stemmer ikke med resultatene.");
    const dialog = await openDialog();
    const save = await dialog.findByRole<HTMLButtonElement>("button", {
      name: "Ingen lag å sette inn",
    });
    expect(save.disabled).toBe(true);

    fireEvent.click(
      dialog.getByRole("checkbox", { name: /Resultatene tilsier A-lag 2/ }),
    );
    fireEvent.click(dialog.getByRole("button", { name: "Sett inn 1 lag" }));

    await waitFor(() =>
      expect(onApply).toHaveBeenCalledWith([
        { matchId: "kf1", payload: { home_entry_id: "A2" } },
      ]),
    );
  });

  test("cannot save when the latest results could not be loaded", async () => {
    renderPanel([groupResult("A", 1, 0), ...QUARTERFINALS], {
      refreshed: false,
    });

    const dialog = await openDialog();
    await dialog.findByText("Kunne ikke hente de siste resultatene.");
    expect(
      dialog.getByRole<HTMLButtonElement>("button", { name: "Sett inn 2 lag" })
        .disabled,
    ).toBe(true);
  });

  test("stays open when a match could not be saved", async () => {
    const { onApply } = renderPanel(
      [groupResult("A", 1, 0), ...QUARTERFINALS],
      { saved: false },
    );

    const dialog = await openDialog();
    fireEvent.click(
      await dialog.findByRole("button", { name: "Sett inn 2 lag" }),
    );

    await waitFor(() => expect(onApply).toHaveBeenCalled());
    screen.getByRole("dialog");
  });

  test("is hidden when there is nothing to fill in", () => {
    renderPanel([
      groupResult("A", 1, 0),
      match("kf1", { home_label: "Seed 1" }),
      match("kf2", {
        home_label: "Vinner gruppe A",
        home_entry_id: "A1",
        home_entry_name: "A-lag 1",
      }),
    ]);

    expect(screen.queryByRole("button", { name: "Foreslå lag" })).toBeNull();
  });
});
