"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import {
  type EntryWithdrawalMatch,
  type EntryWithdrawalPreview,
  editionEntriesQueryKey,
  entryWithdrawalQueryKey,
  fetchEntryWithdrawal,
  withdrawEntry,
} from "@/lib/api/entries-client";
import type { components } from "@/lib/api/generated/openapi";
import { editionMatchesQueryKey } from "@/lib/api/matches-client";
import { isProblemError } from "@/lib/errors/problem";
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
import { formatVenueLabel } from "@/ui/components/scoreboard/scoreboard-utils";

type WithdrawalAction = components["schemas"]["EntryWithdrawalAction"];
type WithdrawalEmails =
  components["schemas"]["EntryWithdrawalResult"]["emails"];

type WithdrawTeamDialogProps = {
  editionId: string;
  entryId: string;
  teamName: string;
  onClose: () => void;
};

const STATUS_LABELS: Record<EntryWithdrawalMatch["status"], string> = {
  scheduled: "Ikke startet",
  in_progress: "Pågår",
  finalized: "Fullført",
  disputed: "Tvist",
};

export function WithdrawTeamDialog({
  editionId,
  entryId,
  teamName,
  onClose,
}: WithdrawTeamDialogProps) {
  const previewQuery = useQuery({
    queryKey: entryWithdrawalQueryKey(entryId),
    queryFn: ({ signal }) => fetchEntryWithdrawal(entryId, { signal }),
    // The administrator must decide from the matches as they are now.
    gcTime: 0,
    staleTime: Number.POSITIVE_INFINITY,
    refetchOnWindowFocus: false,
    retry: false,
  });

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent size="lg">
        <DialogHeader>
          <DialogTitle>Trekk {teamName}?</DialogTitle>
          <DialogDescription>
            Laget får status «Trukket» og forsvinner fra listen over påmeldte
            lag. Dette kan ikke angres.
          </DialogDescription>
        </DialogHeader>
        {previewQuery.data ? (
          <WithdrawTeamForm
            editionId={editionId}
            preview={previewQuery.data}
            onMatchesChanged={() => void previewQuery.refetch()}
            onClose={onClose}
          />
        ) : previewQuery.error ? (
          <p role="alert" className="text-sm text-destructive">
            {describeError(previewQuery.error, "Kunne ikke hente kampene.")}
          </p>
        ) : (
          <p className="text-sm text-muted-foreground">Laster kamper …</p>
        )}
      </DialogContent>
    </Dialog>
  );
}

function WithdrawTeamForm({
  editionId,
  preview,
  onMatchesChanged,
  onClose,
}: {
  editionId: string;
  preview: EntryWithdrawalPreview;
  onMatchesChanged: () => void;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [playedMatchIdsToDelete, setPlayedMatchIdsToDelete] = useState<
    ReadonlySet<string>
  >(new Set());
  const [notifyOpponents, setNotifyOpponents] = useState(false);
  const [subject, setSubject] = useState(preview.notification.subject);
  const [message, setMessage] = useState(preview.notification.message);

  const playedMatches = preview.matches.filter(
    (match) => match.allowed_actions.length > 1,
  );
  const deletedMatches = preview.matches.filter((match) =>
    match.allowed_actions.includes("delete_unplayed"),
  );
  const clearedMatches = preview.matches.filter((match) =>
    match.allowed_actions.includes("clear"),
  );

  function resolveAction(match: EntryWithdrawalMatch): WithdrawalAction {
    if (match.allowed_actions.length > 1) {
      return playedMatchIdsToDelete.has(match.id) ? "delete_played" : "keep";
    }
    return match.allowed_actions[0] ?? "keep";
  }

  const changedMatches = preview.matches.filter(
    (match) => resolveAction(match) !== "keep",
  );
  const recipients = unique(
    changedMatches.flatMap((match) => match.opponent_emails),
  );
  const opponentsWithoutEmail = unique(
    changedMatches.flatMap((match) =>
      match.opponent_name && match.opponent_emails.length === 0
        ? [match.opponent_name]
        : [],
    ),
  );
  const shouldNotify = notifyOpponents && recipients.length > 0;

  const withdrawMutation = useMutation({
    mutationFn: () =>
      withdrawEntry(preview.entry_id, {
        matches: preview.matches.map((match) => ({
          match_id: match.id,
          action: resolveAction(match),
        })),
        ...(shouldNotify ? { notification: { subject, message } } : {}),
      }),
    onSuccess: ({ emails }) => {
      void queryClient.invalidateQueries({
        queryKey: editionEntriesQueryKey(editionId),
      });
      void queryClient.invalidateQueries({
        queryKey: editionMatchesQueryKey(editionId),
      });
      toast.success(`${preview.team_name} er trukket.`);
      if (shouldNotify) {
        showEmailResult(emails);
      }
      onClose();
    },
    onError: (error) => {
      if (isProblemError(error) && error.problem.status === 409) {
        onMatchesChanged();
      }
    },
  });

  const isMessageIncomplete =
    shouldNotify && (!subject.trim() || !message.trim());

  return (
    <form
      className="space-y-5"
      onSubmit={(event) => {
        event.preventDefault();
        withdrawMutation.mutate();
      }}
    >
      {preview.matches.length === 0 ? (
        <p className="text-sm">Laget står ikke i noen kamper.</p>
      ) : null}

      {deletedMatches.length > 0 ? (
        <MatchSection
          title={`Slettes: ${countMatches(deletedMatches.length)} som ikke er spilt`}
          matches={deletedMatches}
        />
      ) : null}

      {clearedMatches.length > 0 ? (
        <MatchSection
          title={`Laget tas ut av ${countMatches(clearedMatches.length)} i sluttspillet`}
          description="Kampene blir stående, slik at du kan sette inn et annet lag."
          matches={clearedMatches}
        />
      ) : null}

      {playedMatches.length > 0 ? (
        <MatchSection
          title={`Du må velge: ${countMatches(playedMatches.length)} som er startet eller spilt`}
          description="Kamper du beholder, teller fortsatt i tabellen, og laget blir stående der. Sletter du en kamp, forsvinner også resultatet, målscorerne og kortene."
          matches={playedMatches}
          renderChoice={(match) => (
            <label className="mt-2 flex items-center gap-2 font-medium">
              <input
                type="checkbox"
                className="h-4 w-4 accent-destructive"
                checked={playedMatchIdsToDelete.has(match.id)}
                aria-label={`Slett ${describeMatch(match)}`}
                onChange={(event) => {
                  const next = new Set(playedMatchIdsToDelete);
                  if (event.target.checked) {
                    next.add(match.id);
                  } else {
                    next.delete(match.id);
                  }
                  setPlayedMatchIdsToDelete(next);
                }}
              />
              Slett kampen og resultatet
            </label>
          )}
        />
      ) : null}

      <fieldset className="space-y-3 border-t border-border pt-4">
        <label className="flex items-start gap-2 text-sm font-medium">
          <input
            type="checkbox"
            className="mt-0.5 h-4 w-4 accent-primary"
            checked={shouldNotify}
            disabled={recipients.length === 0}
            onChange={(event) => setNotifyOpponents(event.target.checked)}
          />
          Send e-post til motstanderne
        </label>
        <p className="text-sm text-muted-foreground">
          {shouldNotify
            ? `Sendes til ${recipients.join(", ")}.`
            : "Ingen får beskjed om at laget er trukket."}
          {opponentsWithoutEmail.length > 0
            ? ` Mangler e-postadresse: ${opponentsWithoutEmail.join(", ")}.`
            : null}
        </p>
        {shouldNotify ? (
          <>
            <div className="space-y-1.5">
              <Label htmlFor="withdraw-subject">Emne</Label>
              <Input
                id="withdraw-subject"
                value={subject}
                maxLength={200}
                onChange={(event) => setSubject(event.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="withdraw-message">Melding</Label>
              <textarea
                id="withdraw-message"
                value={message}
                rows={9}
                maxLength={5000}
                onChange={(event) => setMessage(event.target.value)}
                className="w-full rounded-lg border border-input bg-card px-3 py-2 text-sm focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30"
              />
            </div>
          </>
        ) : null}
      </fieldset>

      {withdrawMutation.error ? (
        <p role="alert" className="text-sm text-destructive">
          {describeError(withdrawMutation.error, "Kunne ikke trekke laget.")}
        </p>
      ) : null}

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Avbryt
        </Button>
        <Button
          type="submit"
          variant="destructive"
          disabled={withdrawMutation.isPending || isMessageIncomplete}
        >
          {withdrawMutation.isPending
            ? "Trekker laget …"
            : shouldNotify
              ? "Trekk laget og send e-post"
              : "Trekk laget"}
        </Button>
      </DialogFooter>
    </form>
  );
}

function MatchSection({
  title,
  description,
  matches,
  renderChoice,
}: {
  title: string;
  description?: string;
  matches: EntryWithdrawalMatch[];
  renderChoice?: (match: EntryWithdrawalMatch) => React.ReactNode;
}) {
  return (
    <section className="space-y-2">
      <h3 className="text-sm font-semibold">{title}</h3>
      {description ? (
        <p className="text-sm text-muted-foreground">{description}</p>
      ) : null}
      <ul className="divide-y divide-border rounded-lg border border-border text-sm">
        {matches.map((match) => (
          <li key={match.id} className="px-3 py-2">
            <p>{describeMatch(match)}</p>
            <p className="text-xs text-muted-foreground tabular-nums">
              {describeDetails(match, Boolean(renderChoice))}
            </p>
            {renderChoice?.(match)}
          </li>
        ))}
      </ul>
    </section>
  );
}

function describeMatch(match: EntryWithdrawalMatch) {
  return `${match.home_name} – ${match.away_name}`;
}

function describeDetails(match: EntryWithdrawalMatch, isPlayed: boolean) {
  return [
    match.kickoff_at
      ? new Date(match.kickoff_at).toLocaleString("nb-NO", {
          dateStyle: "short",
          timeStyle: "short",
          timeZone: "Europe/Oslo",
        })
      : "Tidspunkt ikke satt",
    match.group_code ? `Gruppe ${match.group_code}` : match.code,
    match.venue_name ? formatVenueLabel(match.venue_name) : null,
    isPlayed ? STATUS_LABELS[match.status] : null,
    isPlayed ? `${match.home_score}–${match.away_score}` : null,
    match.event_count > 0
      ? `${match.event_count} ${match.event_count === 1 ? "hendelse" : "hendelser"}`
      : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

function unique(values: string[]) {
  return Array.from(new Set(values));
}

function countMatches(count: number) {
  return `${count} ${count === 1 ? "kamp" : "kamper"}`;
}

function describeError(error: Error, fallback: string) {
  return (
    (isProblemError(error) ? error.problem.detail : null) ??
    (error.message || fallback)
  );
}

function showEmailResult(emails: WithdrawalEmails) {
  if (!emails || emails.failed > 0) {
    toast.error(
      emails && emails.sent > 0
        ? `${emails.failed} e-poster ble ikke sendt. Ta kontakt med motstanderne selv.`
        : "E-posten ble ikke sendt. Ta kontakt med motstanderne selv.",
      { duration: 10_000 },
    );
    return;
  }

  if (emails.sent === 0) {
    toast.warning("Ingen e-post ble sendt, fordi utsending er slått av.", {
      duration: 10_000,
    });
    return;
  }

  toast.success(
    `E-post sendt til ${emails.sent} ${emails.sent === 1 ? "mottaker" : "mottakere"}.`,
  );
}
