"use client";

import { Wand2 } from "lucide-react";
import { useMemo, useState } from "react";
import {
  type KnockoutMatchInput,
  type KnockoutSlot,
  type KnockoutTeam,
  suggestKnockoutTeams,
} from "@/modules/matches/knockout-suggestions";
import { Button } from "@/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/ui/components/dialog";
import type { Match } from "./results-types";

export type KnockoutUpdate = {
  matchId: string;
  payload: { home_entry_id?: string; away_entry_id?: string };
};

type KnockoutSuggestionsPanelProps = {
  matches: Match[];
  /** Loads the latest results. Resolves to false if they could not be loaded. */
  onRefresh: () => Promise<boolean>;
  /** Resolves to false if one or more matches could not be saved. */
  onApply: (updates: KnockoutUpdate[]) => Promise<boolean>;
};

type RefreshState = "loading" | "ready" | "failed";

const TIME_FORMATTER = new Intl.DateTimeFormat("nb-NO", {
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Oslo",
});

export function KnockoutSuggestionsPanel({
  matches,
  onRefresh,
  onApply,
}: KnockoutSuggestionsPanelProps) {
  const [open, setOpen] = useState(false);
  const [refreshState, setRefreshState] = useState<RefreshState>("loading");
  const [isSaving, setIsSaving] = useState(false);
  const [drawnTeams, setDrawnTeams] = useState<Record<string, string>>({});
  const [replacements, setReplacements] = useState<Record<string, boolean>>({});

  const orderedMatches = useMemo(
    () => [...matches].sort(compareByKickoffAndCode),
    [matches],
  );
  const allSlots = useMemo(
    () => suggestKnockoutTeams(orderedMatches.map(toKnockoutInput)),
    [orderedMatches],
  );
  const slots = allSlots.filter((slot) => slot.isEditable);

  const openSlots = slots.filter(
    (slot) => !slot.current && slot.resolution.type !== "unknown",
  );
  const readyCount = openSlots.filter(isReady).length;
  const mismatchCount = slots.filter(isMismatch).length;

  if (!open && openSlots.length + mismatchCount === 0) {
    return null;
  }

  const newTeams = new Map<string, string>();
  for (const slot of slots) {
    const entryId = newTeamFor(slot, drawnTeams, replacements);
    if (entryId) {
      newTeams.set(slotKey(slot), entryId);
    }
  }
  const duplicate = findDuplicateGroupTeam(allSlots, newTeams);
  const canSave =
    newTeams.size > 0 && !duplicate && !isSaving && refreshState === "ready";

  async function refresh() {
    setRefreshState("loading");
    setRefreshState((await onRefresh()) ? "ready" : "failed");
  }

  function handleOpen() {
    setDrawnTeams({});
    setReplacements({});
    setOpen(true);
    void refresh();
  }

  async function handleApply() {
    setIsSaving(true);
    const saved = await onApply(buildUpdates(slots, newTeams));
    setIsSaving(false);
    if (saved) {
      setOpen(false);
    }
  }

  return (
    <>
      <section
        aria-label="Lag til sluttspillet"
        className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 sm:flex-row sm:items-center sm:justify-between"
      >
        <div className="space-y-0.5">
          <h2 className="font-display text-sm font-semibold text-foreground">
            Lag til sluttspillet
          </h2>
          <p className="text-sm text-muted-foreground tabular-nums">
            {summarize(readyCount, openSlots.length, mismatchCount)}
          </p>
        </div>
        <Button
          type="button"
          variant={readyCount + mismatchCount > 0 ? "default" : "outline"}
          onClick={handleOpen}
        >
          <Wand2 className="mr-1.5 h-4 w-4" aria-hidden="true" />
          Foreslå lag
        </Button>
      </section>

      <Dialog
        open={open}
        onOpenChange={(nextOpen) => {
          if (!isSaving) {
            setOpen(nextOpen);
          }
        }}
      >
        <DialogContent size="lg">
          <DialogHeader>
            <DialogTitle>Lag til sluttspillet</DialogTitle>
            <DialogDescription>
              Forslagene bygger på resultatene som er ført. Se over før du
              setter dem inn.
            </DialogDescription>
          </DialogHeader>

          {refreshState === "failed" ? (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
            >
              <span>Kunne ikke hente de siste resultatene.</span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => void refresh()}
              >
                Prøv igjen
              </Button>
            </div>
          ) : null}

          <ul className="space-y-3">
            {orderedMatches.map((match) => {
              const matchSlots = slots.filter(
                (slot) => slot.matchId === match.id,
              );
              if (matchSlots.length === 0) {
                return null;
              }
              return (
                <li
                  key={match.id}
                  className="rounded-lg border border-border p-3"
                >
                  <p className="text-xs font-semibold text-muted-foreground tabular-nums">
                    {matchHeading(match)}
                  </p>
                  <dl className="mt-2 space-y-2">
                    {matchSlots.map((slot) => {
                      const key = slotKey(slot);
                      const drawnKey = drawKey(slot);
                      return (
                        <SlotRow
                          key={key}
                          slot={slot}
                          drawnTeam={drawnTeams[drawnKey] ?? ""}
                          isReplacing={replacements[key] ?? false}
                          onDraw={(entryId) =>
                            setDrawnTeams((current) => ({
                              ...current,
                              [drawnKey]: entryId,
                            }))
                          }
                          onReplace={(replace) =>
                            setReplacements((current) => ({
                              ...current,
                              [key]: replace,
                            }))
                          }
                        />
                      );
                    })}
                  </dl>
                </li>
              );
            })}
          </ul>

          {duplicate ? (
            <p role="alert" className="text-sm font-medium text-destructive">
              {duplicate.name} står på to plasser fra gruppespillet. Velg et
              annet lag på den ene.
            </p>
          ) : null}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={isSaving}
              onClick={() => setOpen(false)}
            >
              Avbryt
            </Button>
            <Button
              type="button"
              disabled={!canSave}
              onClick={() => void handleApply()}
            >
              {isSaving
                ? "Setter inn …"
                : refreshState === "loading"
                  ? "Henter resultater …"
                  : newTeams.size > 0
                    ? `Sett inn ${newTeams.size} lag`
                    : "Ingen lag å sette inn"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

type SlotRowProps = {
  slot: KnockoutSlot;
  drawnTeam: string;
  isReplacing: boolean;
  onDraw: (entryId: string) => void;
  onReplace: (replace: boolean) => void;
};

function SlotRow({
  slot,
  drawnTeam,
  isReplacing,
  onDraw,
  onReplace,
}: SlotRowProps) {
  const { current, label, resolution } = slot;
  const inputId = `knockout-${slotKey(slot)}`;
  const mismatch = isMismatch(slot);

  return (
    <div className="grid gap-1 text-sm sm:grid-cols-[11rem_minmax(0,1fr)] sm:items-baseline sm:gap-3">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="space-y-1.5">
        {current ? (
          <p className="font-medium text-foreground">
            {current.name}{" "}
            <span className="font-normal text-muted-foreground">
              (satt inn)
            </span>
          </p>
        ) : null}

        {resolution.type === "team" && !current ? (
          <p className="font-semibold text-foreground">
            {resolution.team.name}
          </p>
        ) : null}

        {resolution.type === "team" && mismatch ? (
          <label
            htmlFor={inputId}
            className="flex items-start gap-2 text-foreground"
          >
            <input
              id={inputId}
              type="checkbox"
              checked={isReplacing}
              onChange={(event) => onReplace(event.target.checked)}
              className="mt-0.5 h-4 w-4"
            />
            <span>
              Resultatene tilsier {resolution.team.name}. Bytt til dette laget.
            </span>
          </label>
        ) : null}

        {resolution.type === "tie" && (!current || mismatch) ? (
          <>
            <label htmlFor={inputId} className="block text-muted-foreground">
              {resolution.candidates.map((team) => team.name).join(" og ")} står
              helt likt. Trekk lodd og velg laget for {label}.
            </label>
            <select
              id={inputId}
              value={drawnTeam}
              onChange={(event) => onDraw(event.target.value)}
              className="min-h-10 w-full rounded-lg border border-input bg-card px-3 py-2 text-sm focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30"
            >
              <option value="">Ikke trukket ennå</option>
              {resolution.candidates.map((team) => (
                <option key={team.entryId} value={team.entryId}>
                  {team.name}
                </option>
              ))}
            </select>
          </>
        ) : null}

        {resolution.type === "waiting" && !current ? (
          <p className="text-muted-foreground">{resolution.reason}</p>
        ) : null}

        {resolution.type === "unknown" && !current ? (
          <p className="text-muted-foreground">
            Kan ikke regnes ut. Sett inn laget med «Rediger» på kampen.
          </p>
        ) : null}
      </dd>
    </div>
  );
}

function toKnockoutInput(match: Match): KnockoutMatchInput {
  return {
    id: match.id,
    code: match.code ?? null,
    groupId: match.group_id ?? null,
    groupCode: match.group_code ?? null,
    status: match.status,
    outcome: match.outcome ?? null,
    homeEntryId: match.home_entry_id ?? null,
    awayEntryId: match.away_entry_id ?? null,
    homeName: match.home_entry_name ?? null,
    awayName: match.away_entry_name ?? null,
    homeLabel: match.home_label ?? null,
    awayLabel: match.away_label ?? null,
    homeScore: match.home_score?.regulation ?? 0,
    awayScore: match.away_score?.regulation ?? 0,
  };
}

function compareByKickoffAndCode(left: Match, right: Match): number {
  return (
    (left.kickoff_at ?? "").localeCompare(right.kickoff_at ?? "") ||
    (left.code ?? "").localeCompare(right.code ?? "", "nb", { numeric: true })
  );
}

function matchHeading(match: Match): string {
  return [
    match.code ?? "Kamp",
    match.kickoff_at ? TIME_FORMATTER.format(new Date(match.kickoff_at)) : null,
    match.venue_name ? `bane ${match.venue_name}` : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

function summarize(ready: number, open: number, mismatches: number): string {
  const parts: string[] = [];
  if (ready > 0) {
    parts.push(
      `${ready} av ${open} ${open === 1 ? "åpen plass" : "åpne plasser"} kan fylles ut nå.`,
    );
  } else if (open > 0) {
    parts.push(
      `${open} ${open === 1 ? "åpen plass" : "åpne plasser"} venter på resultater.`,
    );
  }
  if (mismatches > 0) {
    parts.push(
      `${mismatches} ${mismatches === 1 ? "plass stemmer" : "plasser stemmer"} ikke med resultatene.`,
    );
  }
  return parts.join(" ");
}

function slotKey(slot: KnockoutSlot): string {
  return `${slot.matchId}-${slot.side}`;
}

/** Slots for the same group position share one draw. */
function drawKey(slot: KnockoutSlot): string {
  return slot.groupPosition ?? slotKey(slot);
}

function isReady(slot: KnockoutSlot): boolean {
  return slot.resolution.type === "team" || slot.resolution.type === "tie";
}

function isMismatch(slot: KnockoutSlot): boolean {
  const { current, resolution } = slot;
  if (!current) {
    return false;
  }
  if (resolution.type === "team") {
    return resolution.team.entryId !== current.entryId;
  }
  return (
    resolution.type === "tie" &&
    (slot.hasConflict ||
      !resolution.candidates.some((team) => team.entryId === current.entryId))
  );
}

function newTeamFor(
  slot: KnockoutSlot,
  drawnTeams: Record<string, string>,
  replacements: Record<string, boolean>,
): string | null {
  const { current, resolution } = slot;
  if (current && !isMismatch(slot)) {
    return null;
  }

  if (resolution.type === "team") {
    return !current || replacements[slotKey(slot)]
      ? resolution.team.entryId
      : null;
  }

  if (resolution.type === "tie") {
    const drawn = resolution.candidates.find(
      (team) => team.entryId === drawnTeams[drawKey(slot)],
    );
    return drawn && drawn.entryId !== current?.entryId ? drawn.entryId : null;
  }

  return null;
}

/**
 * A team finishes in one position only. Finds a team that the new teams would
 * leave in slots for two different positions.
 */
function findDuplicateGroupTeam(
  slots: KnockoutSlot[],
  newTeams: Map<string, string>,
): KnockoutTeam | null {
  const placed = slots.flatMap((slot) => {
    const newEntryId = newTeams.get(slotKey(slot));
    const entryId = newEntryId ?? slot.current?.entryId;
    return entryId && slot.groupPosition
      ? [{ entryId, position: slot.groupPosition, isNew: Boolean(newEntryId) }]
      : [];
  });

  const duplicate = placed.find(
    (team) =>
      team.isNew &&
      placed.some(
        (other) =>
          other.entryId === team.entryId && other.position !== team.position,
      ),
  );

  return duplicate
    ? {
        entryId: duplicate.entryId,
        name: teamName(slots, duplicate.entryId),
      }
    : null;
}

function teamName(slots: KnockoutSlot[], entryId: string): string {
  for (const { current, resolution } of slots) {
    const teams = [
      current,
      ...(resolution.type === "team" ? [resolution.team] : []),
      ...(resolution.type === "tie" ? resolution.candidates : []),
    ];
    const team = teams.find((candidate) => candidate?.entryId === entryId);
    if (team) {
      return team.name;
    }
  }
  return "Et lag";
}

function buildUpdates(
  slots: KnockoutSlot[],
  newTeams: Map<string, string>,
): KnockoutUpdate[] {
  const updates = new Map<string, KnockoutUpdate>();

  for (const slot of slots) {
    const entryId = newTeams.get(slotKey(slot));
    if (!entryId) {
      continue;
    }
    const update = updates.get(slot.matchId) ?? {
      matchId: slot.matchId,
      payload: {},
    };
    if (slot.side === "home") {
      update.payload.home_entry_id = entryId;
    } else {
      update.payload.away_entry_id = entryId;
    }
    updates.set(slot.matchId, update);
  }

  return Array.from(updates.values());
}
