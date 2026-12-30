"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ClipboardPaste, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import {
  type ImportSquadMembersRequest,
  type ImportSquadMembersResponse,
  importSquadMembers,
  squadMembersQueryKey,
} from "@/lib/api/squads-client";
import { teamRosterQueryKey } from "@/lib/api/teams-client";
import { isProblemError } from "@/lib/errors/problem";
import { Badge } from "@/ui/components/badge";
import { Button } from "@/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/ui/components/dialog";
import { Input } from "@/ui/components/input";
import { Label } from "@/ui/components/label";
import {
  NEW_PLAYER,
  type PlayerListRow,
  parsePlayerList,
  type ReviewedRow,
  type RosterPlayer,
  reviewPlayerList,
  type SquadPlayer,
  toImportRequest,
} from "./player-list";

type PlayerListDialogProps = {
  squadId: string;
  teamId: string;
  teamName: string;
  squad: SquadPlayer[];
  roster: RosterPlayer[];
  canModifyExisting: boolean;
};

const PLACEHOLDER = "10 Ola Nordmann\n7 Kari Hansen\nPer Olsen 4";

export function PlayerListDialog({
  squadId,
  teamId,
  teamName,
  squad,
  roster,
  canModifyExisting,
}: PlayerListDialogProps) {
  const queryClient = useQueryClient();
  // Kept here and not in the content, so that closing the dialog loses nothing.
  const [isOpen, setIsOpen] = useState(false);
  const [text, setText] = useState("");
  const [rows, setRows] = useState<PlayerListRow[] | null>(null);
  const [isNumberedFromOne, setIsNumberedFromOne] = useState(false);
  const [removedMemberIds, setRemovedMemberIds] = useState<ReadonlySet<string>>(
    new Set(),
  );

  const importMutation = useMutation({
    mutationFn: (payload: ImportSquadMembersRequest) =>
      importSquadMembers(squadId, payload),
    onSuccess: (result) => {
      toast.success(describeResult(result));
      setIsOpen(false);
      setText("");
      resetReview();
    },
    // After a conflict the preview must show the squad as it is now.
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({
          queryKey: squadMembersQueryKey(squadId),
        }),
        queryClient.invalidateQueries({
          queryKey: teamRosterQueryKey(teamId),
        }),
      ]),
  });

  function resetReview() {
    setRows(null);
    setRemovedMemberIds(new Set());
    setIsNumberedFromOne(false);
  }

  function handleReview() {
    const parsed = parsePlayerList(text);
    setRows(parsed.rows);
    setIsNumberedFromOne(parsed.isNumberedFromOne);
    setRemovedMemberIds(new Set());
    importMutation.reset();
  }

  function updateRow(id: number, changes: Partial<PlayerListRow>) {
    setRows(
      (current) =>
        current?.map((row) => (row.id === id ? { ...row, ...changes } : row)) ??
        null,
    );
  }

  function toggleRemoved(memberId: string) {
    setRemovedMemberIds((current) => {
      const next = new Set(current);
      if (!next.delete(memberId)) {
        next.add(memberId);
      }
      return next;
    });
  }

  const review = rows
    ? reviewPlayerList({
        rows,
        squad,
        roster,
        removedMemberIds,
        canModifyExisting,
      })
    : null;
  const request = review ? toImportRequest(review, removedMemberIds) : null;

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => setIsOpen(true)}
      >
        <ClipboardPaste className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
        Lim inn spillerliste
      </Button>
      <Dialog
        open={isOpen}
        onOpenChange={(open) => !importMutation.isPending && setIsOpen(open)}
      >
        <DialogContent size={review ? "xl" : "lg"}>
          {review && request ? (
            <>
              <DialogHeader>
                <DialogTitle>Se over listen for {teamName}</DialogTitle>
                <DialogDescription>
                  Rett det som er feil. Ingenting lagres før du trykker «Lagre
                  listen».
                </DialogDescription>
              </DialogHeader>
              {isNumberedFromOne ? (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm">
                  <p>Listen er nummerert 1, 2, 3 … Er det ikke draktnumrene?</p>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setRows(
                        rows?.map((row) => ({ ...row, jerseyNumber: "" })) ??
                          null,
                      );
                      setIsNumberedFromOne(false);
                    }}
                  >
                    Fjern numrene
                  </Button>
                </div>
              ) : null}
              {review.rows.length > 0 ? (
                <ol
                  aria-label="Spillere på listen"
                  className="divide-y divide-border"
                >
                  {review.rows.map((reviewed, index) => (
                    <PlayerRow
                      key={reviewed.row.id}
                      reviewed={reviewed}
                      label={`linje ${index + 1}`}
                      canModifyExisting={canModifyExisting}
                      onChange={(changes) =>
                        updateRow(reviewed.row.id, changes)
                      }
                      onDelete={() =>
                        setRows(
                          rows?.filter((row) => row.id !== reviewed.row.id) ??
                            null,
                        )
                      }
                    />
                  ))}
                </ol>
              ) : (
                <p className="text-sm text-muted-foreground">
                  Fant ingen spillere i teksten.
                </p>
              )}
              <MissingPlayers
                players={review.missingPlayers}
                removedMemberIds={removedMemberIds}
                canRemove={canModifyExisting}
                onToggle={toggleRemoved}
                onSelectAll={(memberIds) =>
                  setRemovedMemberIds(
                    new Set([...removedMemberIds, ...memberIds]),
                  )
                }
              />
              {importMutation.error ? (
                <p role="alert" className="text-sm text-destructive">
                  {describeError(importMutation.error)}
                </p>
              ) : null}
              {review.hasErrors ? (
                <p className="text-sm text-muted-foreground">
                  Rett linjene med rød tekst før du lagrer.
                </p>
              ) : null}
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  disabled={importMutation.isPending}
                  onClick={resetReview}
                >
                  Tilbake til teksten
                </Button>
                <Button
                  type="button"
                  disabled={
                    review.hasErrors ||
                    review.rows.length === 0 ||
                    importMutation.isPending
                  }
                  onClick={() => importMutation.mutate(request)}
                >
                  {importMutation.isPending ? "Lagrer …" : "Lagre listen"}
                </Button>
              </DialogFooter>
            </>
          ) : (
            <>
              <DialogHeader>
                <DialogTitle>Lim inn spillerliste for {teamName}</DialogTitle>
                <DialogDescription>
                  Én spiller per linje. Draktnummeret kan stå foran eller bak
                  navnet, eller utelates.
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-2">
                <Label htmlFor="player-list-text">Spillere</Label>
                <textarea
                  id="player-list-text"
                  rows={12}
                  value={text}
                  onChange={(event) => setText(event.target.value)}
                  placeholder={PLACEHOLDER}
                  className="flex w-full rounded-lg border border-input bg-card px-3 py-2 text-base placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm"
                />
              </div>
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setIsOpen(false)}
                >
                  Avbryt
                </Button>
                <Button
                  type="button"
                  disabled={!text.trim()}
                  onClick={handleReview}
                >
                  Se over listen
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

function PlayerRow({
  reviewed,
  label,
  canModifyExisting,
  onChange,
  onDelete,
}: {
  reviewed: ReviewedRow;
  label: string;
  canModifyExisting: boolean;
  onChange: (changes: Partial<PlayerListRow>) => void;
  onDelete: () => void;
}) {
  const { row, candidates, match, needsChoice, errors } = reviewed;
  const registeredNumber = match?.squadPlayer?.jerseyNumber ?? null;
  const isNumberLocked = Boolean(match?.squadPlayer) && !canModifyExisting;
  const selected = needsChoice ? "" : (match?.key ?? NEW_PLAYER);

  return (
    <li className="space-y-2 py-3">
      <div className="grid grid-cols-[4rem_1fr_1fr_2.25rem] items-center gap-2">
        <Input
          aria-label={`Draktnummer, ${label}`}
          inputMode="numeric"
          className="px-2 text-center tabular-nums"
          placeholder={registeredNumber?.toString() ?? "Nr"}
          value={
            isNumberLocked
              ? (registeredNumber?.toString() ?? "")
              : row.jerseyNumber
          }
          disabled={isNumberLocked}
          onChange={(event) => onChange({ jerseyNumber: event.target.value })}
        />
        <Input
          aria-label={`Fornavn, ${label}`}
          className="px-2"
          placeholder="Fornavn"
          value={row.firstName}
          onChange={(event) =>
            onChange({ firstName: event.target.value, choice: null })
          }
        />
        <Input
          aria-label={`Etternavn, ${label}`}
          className="px-2"
          placeholder="Etternavn"
          value={row.lastName}
          onChange={(event) =>
            onChange({ lastName: event.target.value, choice: null })
          }
        />
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-9 w-9 p-0 text-muted-foreground"
          aria-label={`Slett ${label}`}
          onClick={onDelete}
        >
          <Trash2 className="h-4 w-4" aria-hidden="true" />
        </Button>
      </div>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        {needsChoice || candidates.length > 0 ? (
          <select
            aria-label={`Hvem er spilleren, ${label}`}
            className="min-h-9 max-w-full rounded-lg border border-input bg-card px-2 text-sm"
            value={selected}
            onChange={(event) => onChange({ choice: event.target.value })}
          >
            {needsChoice ? (
              <option value="" disabled>
                Velg …
              </option>
            ) : null}
            {candidates.map((candidate) => (
              <option key={candidate.key} value={candidate.key}>
                {candidate.name}{" "}
                {candidate.squadPlayer ? "(i troppen)" : "(i stallen)"}
              </option>
            ))}
            <option value={NEW_PLAYER}>Ny spiller</option>
          </select>
        ) : (
          <Badge variant="accent">Ny spiller</Badge>
        )}
        {match?.squadPlayer &&
        reviewed.jerseyNumber !== match.squadPlayer.jerseyNumber ? (
          <span className="text-muted-foreground tabular-nums">
            Nytt nummer: {formatNumber(match.squadPlayer.jerseyNumber)} →{" "}
            {formatNumber(reviewed.jerseyNumber)}
          </span>
        ) : null}
      </div>
      {errors.map((error) => (
        <p key={error} className="text-sm text-destructive">
          {error}
        </p>
      ))}
    </li>
  );
}

function MissingPlayers({
  players,
  removedMemberIds,
  canRemove,
  onToggle,
  onSelectAll,
}: {
  players: SquadPlayer[];
  removedMemberIds: ReadonlySet<string>;
  canRemove: boolean;
  onToggle: (memberId: string) => void;
  onSelectAll: (memberIds: string[]) => void;
}) {
  if (players.length === 0) {
    return null;
  }
  const withoutEvents = players.filter((player) => player.eventCount === 0);

  return (
    <section
      aria-label="Spillere som ikke står på listen"
      className="space-y-3 border-t border-border pt-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">
          I troppen, men ikke på listen ({players.length})
        </h3>
        {canRemove && withoutEvents.length > 1 ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() =>
              onSelectAll(withoutEvents.map((player) => player.memberId))
            }
          >
            Velg alle uten mål og kort
          </Button>
        ) : null}
      </div>
      <p className="text-sm text-muted-foreground">
        {canRemove
          ? "De blir i troppen hvis du ikke krysser av for å fjerne dem. De blir uansett stående i stallen."
          : "De blir i troppen. Bare turneringsadministrator kan fjerne spillere nå."}
      </p>
      <ul className="space-y-2">
        {players.map((player) => {
          const label = `${player.jerseyNumber === null ? "" : `#${player.jerseyNumber} `}${player.name}`;
          return (
            <li key={player.memberId} className="text-sm">
              {canRemove ? (
                <label className="flex min-h-8 items-center gap-2">
                  <input
                    type="checkbox"
                    className="h-4 w-4"
                    checked={removedMemberIds.has(player.memberId)}
                    onChange={() => onToggle(player.memberId)}
                  />
                  Fjern {label}
                </label>
              ) : (
                label
              )}
              {canRemove && player.eventCount > 0 ? (
                <p className="pl-6 text-destructive">
                  {describeEvents(player.eventCount)}
                </p>
              ) : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Warning shown before a player with goals or cards is removed. */
export function describeEvents(eventCount: number): string {
  const events = eventCount === 1 ? "hendelse" : "hendelser";
  return `Registrert på ${eventCount} ${events} (mål, målgivende eller kort). Fjernes spilleren, telles det ikke lenger i statistikken. Resultatene endres ikke.`;
}

function formatNumber(number: number | null): string {
  return number === null ? "uten" : `#${number}`;
}

function describeResult(result: ImportSquadMembersResponse): string {
  const changes = [
    result.added > 0 && `${result.added} lagt til`,
    result.updated > 0 && `${result.updated} fikk nytt nummer`,
    result.removed > 0 && `${result.removed} fjernet`,
  ].filter(Boolean);
  return changes.length > 0
    ? `Listen er lagret: ${changes.join(", ")}.`
    : "Troppen var allerede lik listen.";
}

function describeError(error: unknown): string {
  if (isProblemError(error)) {
    return error.problem.detail ?? error.problem.title;
  }
  return "Kunne ikke lagre listen. Ingenting er endret. Prøv igjen.";
}
