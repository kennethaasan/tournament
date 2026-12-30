"use client";

import { useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowRight,
  Check,
  ChevronDown,
  Minus,
  Plus,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { EntryReview } from "@/lib/api/entries-client";
import type { components } from "@/lib/api/generated/openapi";
import { fetchMatch, matchDetailQueryKey } from "@/lib/api/matches-client";
import {
  ensureEntrySquad,
  entrySquadQueryKey,
  fetchSquadMembers,
  squadMembersQueryKey,
} from "@/lib/api/squads-client";
import {
  addSquadMember,
  fetchTeamRoster,
  teamRosterQueryKey,
} from "@/lib/api/teams-client";
import type { Venue } from "@/lib/api/venues-client";
import { cn } from "@/lib/utils/cn";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/ui/components/alert-dialog";
import { Badge } from "@/ui/components/badge";
import { Button } from "@/ui/components/button";
import { mergeEventRows, toEventInputs } from "./match-event-merge";
import {
  buildRosterOptions,
  createEventDraft,
  deriveOptionalScoreInputs,
  hasAnyScoreValues,
  hasFormValueChanges,
  normalizeMatchStatus,
  parseMinute,
  parseScore,
  resolveOptionalScores,
  statusLabel,
  toLocalInput,
  toMatchFormValues,
} from "./results-helpers";
import type {
  Match,
  MatchEventDraft,
  MatchEventInput,
  MatchEventSide,
  MatchEventType,
  MatchFormValues,
  MatchStatus,
  OptionalScoreInputs,
  OptionalScores,
} from "./results-types";

type MatchEditorCardProps = {
  match: Match;
  entries: EntryReview[];
  entryMap: Map<string, EntryReview>;
  venues: Venue[];
  isSaving: boolean;
  isDeleting: boolean;
  hasNextMatch?: boolean;
  /** Increases when a save was rejected and the stored match must be shown. */
  conflictCount?: number;
  /** Increases when a save was rejected and the stored events may be newer. */
  eventsConflictCount?: number;
  onSave: (
    payload: components["schemas"]["UpdateMatchRequest"],
  ) => Promise<boolean>;
  onSaveAndNext?: (
    payload: components["schemas"]["UpdateMatchRequest"],
  ) => Promise<boolean>;
  onDelete: () => Promise<boolean>;
  onClose?: () => void;
};

const EMPTY_SQUAD_MEMBERS: components["schemas"]["SquadMember"][] = [];

const SCORE_FIELDS: Array<keyof MatchFormValues> = [
  "homeScore",
  "awayScore",
  "homeExtraTime",
  "awayExtraTime",
  "homePenalties",
  "awayPenalties",
];

const STATUS_OPTIONS: Array<{ value: MatchStatus; label: string }> = [
  { value: "scheduled", label: "Planlagt" },
  { value: "in_progress", label: "Pågår" },
  { value: "finalized", label: "Fullført" },
  { value: "disputed", label: "Tvist" },
];

const KICKOFF_FORMATTER = new Intl.DateTimeFormat("nb-NO", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Europe/Oslo",
});

export function MatchEditorCard({
  match,
  entries,
  entryMap,
  venues,
  isSaving,
  isDeleting,
  hasNextMatch = false,
  conflictCount = 0,
  eventsConflictCount = 0,
  onSave,
  onSaveAndNext,
  onDelete,
  onClose,
}: MatchEditorCardProps) {
  const lastMatchIdRef = useRef<string | null>(null);
  const lastConflictCountRef = useRef(conflictCount);
  const [homeScore, setHomeScore] = useState(match.home_score?.regulation ?? 0);
  const [awayScore, setAwayScore] = useState(match.away_score?.regulation ?? 0);
  const [status, setStatus] = useState<MatchStatus>(
    normalizeMatchStatus(match.status),
  );
  const [optionalScoreInputs, setOptionalScoreInputs] =
    useState<OptionalScoreInputs>(() => deriveOptionalScoreInputs(match));
  const [kickoffAt, setKickoffAt] = useState(
    match.kickoff_at ? toLocalInput(match.kickoff_at) : "",
  );
  const [venueId, setVenueId] = useState(match.venue_id ?? "");
  const [code, setCode] = useState(match.code ?? "");
  const [homeEntryId, setHomeEntryId] = useState(match.home_entry_id ?? "");
  const [awayEntryId, setAwayEntryId] = useState(match.away_entry_id ?? "");
  const [homePlaceholder, setHomePlaceholder] = useState(
    match.home_entry_id ? "" : (match.home_entry_name ?? ""),
  );
  const [awayPlaceholder, setAwayPlaceholder] = useState(
    match.away_entry_id ? "" : (match.away_entry_name ?? ""),
  );
  const [homePlaceholderTouched, setHomePlaceholderTouched] = useState(false);
  const [awayPlaceholderTouched, setAwayPlaceholderTouched] = useState(false);
  const [matchError, setMatchError] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [optionalScoreError, setOptionalScoreError] = useState<string | null>(
    null,
  );
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [eventsOpen] = useState(true);
  const [eventRows, setEventRows] = useState<MatchEventDraft[]>([]);
  const [eventsDirty, setEventsDirty] = useState(false);
  // The stored events the rows started from, like `baseline` for the result.
  const [eventsBaseline, setEventsBaseline] = useState<
    MatchEventDraft[] | null
  >(null);
  const [eventsNotice, setEventsNotice] = useState<string | null>(null);
  const lastEventsConflictCountRef = useRef(eventsConflictCount);
  const [eventsError, setEventsError] = useState<string | null>(null);
  const [eventsSaving, setEventsSaving] = useState(false);
  const [pendingEventFocusId, setPendingEventFocusId] = useState<string | null>(
    null,
  );

  // The stored values the form started from. Only differences from these are
  // saved, so changes made on other devices in the meantime are kept.
  const [baseline, setBaseline] = useState(() => toMatchFormValues(match));
  const formValues: MatchFormValues = {
    ...optionalScoreInputs,
    homeScore,
    awayScore,
    status,
    kickoffAt,
    venueId,
    code,
    homeEntryId,
    awayEntryId,
    homePlaceholder,
    awayPlaceholder,
  };
  const hasUnsavedValues = hasFormValueChanges(formValues, baseline);

  useEffect(() => {
    const isSameMatch = lastMatchIdRef.current === match.id;
    const isConflict = lastConflictCountRef.current !== conflictCount;
    lastMatchIdRef.current = match.id;
    lastConflictCountRef.current = conflictCount;

    // The match list is refetched regularly: never discard unsaved input.
    if (isSameMatch && hasUnsavedValues && !isConflict) {
      return;
    }

    const next = toMatchFormValues(match);
    setBaseline(next);
    setHomeScore(next.homeScore);
    setAwayScore(next.awayScore);
    setStatus(next.status);
    setOptionalScoreInputs(deriveOptionalScoreInputs(match));
    setKickoffAt(next.kickoffAt);
    setVenueId(next.venueId);
    setCode(next.code);
    setHomeEntryId(next.homeEntryId);
    setAwayEntryId(next.awayEntryId);
    setHomePlaceholder(next.homePlaceholder);
    setAwayPlaceholder(next.awayPlaceholder);
    setHomePlaceholderTouched(false);
    setAwayPlaceholderTouched(false);
    setMatchError(null);
    setStatusNotice(null);
    setOptionalScoreError(null);
    if (!isSameMatch) {
      setEventRows([]);
      setEventsDirty(false);
      setEventsBaseline(null);
      setEventsNotice(null);
      setEventsError(null);
      setPendingEventFocusId(null);
      setDeleteDialogOpen(false);
    }
  }, [match, hasUnsavedValues, conflictCount]);

  const homeEntry = homeEntryId ? entryMap.get(homeEntryId) : null;
  const awayEntry = awayEntryId ? entryMap.get(awayEntryId) : null;
  const homeTeamId = homeEntry?.team.id ?? null;
  const awayTeamId = awayEntry?.team.id ?? null;

  const matchLabel = code.trim() || match.group_code || "Uten kode";
  const homeLabel =
    homeEntry?.team.name ??
    match.home_entry_name ??
    match.home_entry_id ??
    "Ukjent";
  const awayLabel =
    awayEntry?.team.name ??
    match.away_entry_name ??
    match.away_entry_id ??
    "Ukjent";
  const idBase = `match-${match.id}`;

  const matchDetailQuery = useQuery({
    queryKey: matchDetailQueryKey(match.id),
    queryFn: ({ signal }) => fetchMatch(match.id, { signal }),
    enabled: eventsOpen,
  });

  const homeRosterQuery = useQuery({
    queryKey: homeTeamId ? teamRosterQueryKey(homeTeamId) : ["team", "none"],
    queryFn: ({ signal }) =>
      homeTeamId ? fetchTeamRoster(homeTeamId, { signal }) : Promise.reject(),
    enabled: eventsOpen && Boolean(homeTeamId),
  });

  const awayRosterQuery = useQuery({
    queryKey: awayTeamId ? teamRosterQueryKey(awayTeamId) : ["team", "none"],
    queryFn: ({ signal }) =>
      awayTeamId ? fetchTeamRoster(awayTeamId, { signal }) : Promise.reject(),
    enabled: eventsOpen && Boolean(awayTeamId),
  });

  const homeSquadQuery = useQuery({
    queryKey: homeEntryId ? entrySquadQueryKey(homeEntryId) : ["entry", "none"],
    queryFn: ({ signal }) =>
      homeEntryId
        ? ensureEntrySquad(homeEntryId, { signal })
        : Promise.reject(),
    enabled: eventsOpen && Boolean(homeEntryId),
  });

  const awaySquadQuery = useQuery({
    queryKey: awayEntryId ? entrySquadQueryKey(awayEntryId) : ["entry", "none"],
    queryFn: ({ signal }) =>
      awayEntryId
        ? ensureEntrySquad(awayEntryId, { signal })
        : Promise.reject(),
    enabled: eventsOpen && Boolean(awayEntryId),
  });

  const homeSquadId = homeSquadQuery.data?.id ?? null;
  const awaySquadId = awaySquadQuery.data?.id ?? null;

  const homeSquadMembersQuery = useQuery({
    queryKey: homeSquadId
      ? squadMembersQueryKey(homeSquadId)
      : ["squad", "none"],
    queryFn: ({ signal }) =>
      homeSquadId
        ? fetchSquadMembers(homeSquadId, { signal })
        : Promise.reject(),
    enabled: eventsOpen && Boolean(homeSquadId),
  });

  const awaySquadMembersQuery = useQuery({
    queryKey: awaySquadId
      ? squadMembersQueryKey(awaySquadId)
      : ["squad", "none"],
    queryFn: ({ signal }) =>
      awaySquadId
        ? fetchSquadMembers(awaySquadId, { signal })
        : Promise.reject(),
    enabled: eventsOpen && Boolean(awaySquadId),
  });

  const homeRoster = homeRosterQuery.data ?? null;
  const awayRoster = awayRosterQuery.data ?? null;
  const homeSquadMembers = homeSquadMembersQuery.data ?? EMPTY_SQUAD_MEMBERS;
  const awaySquadMembers = awaySquadMembersQuery.data ?? EMPTY_SQUAD_MEMBERS;

  const homeMembersById = useMemo(
    () => new Map(homeSquadMembers.map((member) => [member.id, member])),
    [homeSquadMembers],
  );
  const awayMembersById = useMemo(
    () => new Map(awaySquadMembers.map((member) => [member.id, member])),
    [awaySquadMembers],
  );

  const matchEventDrafts = useMemo(() => {
    if (!matchDetailQuery.data) {
      return null;
    }
    return (matchDetailQuery.data.events ?? []).map((event) => {
      const memberMap =
        event.team_side === "home" ? homeMembersById : awayMembersById;
      const member = event.squad_member_id
        ? (memberMap.get(event.squad_member_id) ?? null)
        : null;
      return {
        id: event.id,
        teamSide: event.team_side,
        eventType: event.event_type,
        minute: String(event.minute ?? 0),
        stoppageTime: event.stoppage_time?.toString() ?? "",
        membershipId: member?.membership_id ?? "",
        squadMemberId: event.squad_member_id ?? null,
      } satisfies MatchEventDraft;
    });
  }, [awayMembersById, homeMembersById, matchDetailQuery.data]);

  useEffect(() => {
    if (!eventsOpen || eventsDirty || !matchEventDrafts) {
      return;
    }
    setEventRows(matchEventDrafts);
    setEventsBaseline(matchEventDrafts);
    setEventsNotice(null);
    setEventsDirty(false);
  }, [eventsOpen, eventsDirty, matchEventDrafts]);

  useEffect(() => {
    if (lastEventsConflictCountRef.current === eventsConflictCount) {
      return;
    }
    if (!eventsDirty || !eventsBaseline || !matchEventDrafts) {
      lastEventsConflictCountRef.current = eventsConflictCount;
      return;
    }

    const memberIds = new Map(
      [...homeMembersById.values(), ...awayMembersById.values()].map(
        (member) => [member.membership_id, member.id],
      ),
    );
    const merged = mergeEventRows({
      baseline: eventsBaseline,
      stored: matchEventDrafts,
      rows: eventRows,
      getPlayerKey: (row) =>
        row.squadMemberId ??
        memberIds.get(row.membershipId) ??
        row.membershipId,
    });
    if (!merged) {
      // The events from the other device have not arrived yet.
      return;
    }
    lastEventsConflictCountRef.current = eventsConflictCount;
    setEventRows(merged);
    setEventsBaseline(matchEventDrafts);
    setEventsNotice(
      "Hendelsene ble endret på en annen enhet. Listen viser nå både det som er lagret der, og endringene dine. Se etter mål og kort som står to ganger, og lagre på nytt.",
    );
  }, [
    eventsConflictCount,
    eventsDirty,
    eventsBaseline,
    matchEventDrafts,
    eventRows,
    homeMembersById,
    awayMembersById,
  ]);

  useEffect(() => {
    if (!eventsOpen || eventRows.length === 0) {
      return;
    }
    setEventRows((prev) => {
      let hasChanges = false;
      const next = prev.map((row) => {
        if (row.membershipId || !row.squadMemberId) {
          return row;
        }
        const memberMap =
          row.teamSide === "home" ? homeMembersById : awayMembersById;
        const member = memberMap.get(row.squadMemberId);
        if (!member?.membership_id) {
          return row;
        }
        hasChanges = true;
        return { ...row, membershipId: member.membership_id };
      });
      return hasChanges ? next : prev;
    });
  }, [eventsOpen, eventRows.length, homeMembersById, awayMembersById]);

  const homeRosterOptions = useMemo(
    () => buildRosterOptions(homeRoster, homeSquadMembers),
    [homeRoster, homeSquadMembers],
  );
  const awayRosterOptions = useMemo(
    () => buildRosterOptions(awayRoster, awaySquadMembers),
    [awayRoster, awaySquadMembers],
  );

  const eventsLoading =
    eventsOpen &&
    (matchDetailQuery.isLoading ||
      homeRosterQuery.isLoading ||
      awayRosterQuery.isLoading ||
      homeSquadQuery.isLoading ||
      awaySquadQuery.isLoading ||
      homeSquadMembersQuery.isLoading ||
      awaySquadMembersQuery.isLoading);

  const eventsLoadError =
    matchDetailQuery.error instanceof Error
      ? matchDetailQuery.error.message
      : homeRosterQuery.error instanceof Error
        ? homeRosterQuery.error.message
        : awayRosterQuery.error instanceof Error
          ? awayRosterQuery.error.message
          : homeSquadQuery.error instanceof Error
            ? homeSquadQuery.error.message
            : awaySquadQuery.error instanceof Error
              ? awaySquadQuery.error.message
              : homeSquadMembersQuery.error instanceof Error
                ? homeSquadMembersQuery.error.message
                : awaySquadMembersQuery.error instanceof Error
                  ? awaySquadMembersQuery.error.message
                  : null;

  useEffect(() => {
    if (!pendingEventFocusId) {
      return;
    }
    const element = document.getElementById(
      `${idBase}-player-${pendingEventFocusId}`,
    );
    if (element instanceof HTMLSelectElement) {
      element.focus();
      setPendingEventFocusId(null);
    }
  }, [idBase, pendingEventFocusId]);

  const loggedGoals = useMemo(() => {
    let home = 0;
    let away = 0;
    for (const row of eventRows) {
      if (row.eventType === "goal" || row.eventType === "own_goal") {
        if (row.teamSide === "home") {
          home += 1;
        } else {
          away += 1;
        }
      }
    }
    return { home, away };
  }, [eventRows]);

  const hasOptionalScores =
    optionalScoreInputs.homeExtraTime.trim().length > 0 ||
    optionalScoreInputs.awayExtraTime.trim().length > 0 ||
    optionalScoreInputs.homePenalties.trim().length > 0 ||
    optionalScoreInputs.awayPenalties.trim().length > 0;

  const missingTeams = !homeEntryId || !awayEntryId;

  function applyScoreChange(side: "home" | "away", nextScore: number) {
    const safeScore = Math.max(0, nextScore);
    const nextHomeScore = side === "home" ? safeScore : homeScore;
    const nextAwayScore = side === "away" ? safeScore : awayScore;

    if (side === "home") {
      setHomeScore(safeScore);
    } else {
      setAwayScore(safeScore);
    }

    if (hasAnyScoreValues(nextHomeScore, nextAwayScore, optionalScoreInputs)) {
      if (status !== "finalized" && status !== "in_progress") {
        setStatus("finalized");
        setStatusNotice(
          "Resultat registrert. Status settes automatisk til Fullført.",
        );
      }
    } else {
      setStatusNotice(null);
    }
  }

  function handleScoreChange(side: "home" | "away", value: string) {
    applyScoreChange(side, parseScore(value));
  }

  function handleOptionalScoreChange(
    field: keyof OptionalScoreInputs,
    value: string,
  ) {
    setOptionalScoreInputs((prev) => {
      const next = { ...prev, [field]: value };
      if (hasAnyScoreValues(homeScore, awayScore, next)) {
        if (status !== "finalized" && status !== "in_progress") {
          setStatus("finalized");
          setStatusNotice(
            "Resultat registrert. Status settes automatisk til Fullført.",
          );
        }
      } else {
        setStatusNotice(null);
      }

      const resolved = resolveOptionalScores(next);
      setOptionalScoreError(resolved.error);
      return next;
    });
  }

  function resolveOptionalScoresForPayload(): {
    values: OptionalScores;
    includeExtraTime: boolean;
    includePenalties: boolean;
  } | null {
    const resolved = resolveOptionalScores(optionalScoreInputs);
    if (resolved.error) {
      setMatchError(resolved.error);
      return null;
    }
    const hasExtraTimeInput =
      optionalScoreInputs.homeExtraTime.trim().length > 0 ||
      optionalScoreInputs.awayExtraTime.trim().length > 0;
    const hasPenaltiesInput =
      optionalScoreInputs.homePenalties.trim().length > 0 ||
      optionalScoreInputs.awayPenalties.trim().length > 0;
    const includeExtraTime =
      hasExtraTimeInput ||
      baseline.homeExtraTime !== "" ||
      baseline.awayExtraTime !== "";
    const includePenalties =
      hasPenaltiesInput ||
      baseline.homePenalties !== "" ||
      baseline.awayPenalties !== "";

    return {
      values: resolved.values,
      includeExtraTime,
      includePenalties,
    };
  }

  function updateEventRow(id: string, patch: Partial<MatchEventDraft>) {
    setEventRows((prev) =>
      prev.map((row) => (row.id === id ? { ...row, ...patch } : row)),
    );
    setEventsDirty(true);
  }

  function buildMatchPayload(optionalScores?: {
    values: OptionalScores;
    includeExtraTime: boolean;
    includePenalties: boolean;
  }): components["schemas"]["UpdateMatchRequest"] {
    const score: {
      home: components["schemas"]["ScoreBreakdown"];
      away: components["schemas"]["ScoreBreakdown"];
    } = {
      home: { regulation: homeScore },
      away: { regulation: awayScore },
    };

    const payload: components["schemas"]["UpdateMatchRequest"] = {};

    if (hasFormValueChanges(formValues, baseline, SCORE_FIELDS)) {
      payload.score = score;
    }

    if (status !== baseline.status) {
      payload.status = status;
    }

    if (payload.score || payload.status) {
      const { values } = resolveOptionalScores(baseline);
      payload.expected = {
        status: baseline.status,
        home_score: {
          regulation: baseline.homeScore,
          extra_time: values.homeExtraTime,
          penalties: values.homePenalties,
        },
        away_score: {
          regulation: baseline.awayScore,
          extra_time: values.awayExtraTime,
          penalties: values.awayPenalties,
        },
      };
    }

    if (optionalScores?.includeExtraTime) {
      score.home.extra_time = optionalScores.values.homeExtraTime ?? null;
      score.away.extra_time = optionalScores.values.awayExtraTime ?? null;
    }

    if (optionalScores?.includePenalties) {
      score.home.penalties = optionalScores.values.homePenalties ?? null;
      score.away.penalties = optionalScores.values.awayPenalties ?? null;
    }

    if (kickoffAt !== baseline.kickoffAt) {
      payload.kickoff_at = kickoffAt ? new Date(kickoffAt).toISOString() : null;
    }

    if (venueId !== baseline.venueId) {
      payload.venue_id = venueId || null;
    }

    const trimmedCode = code.trim();
    if (trimmedCode !== baseline.code) {
      payload.code = trimmedCode.length > 0 ? trimmedCode : null;
    }

    if (homeEntryId !== baseline.homeEntryId) {
      payload.home_entry_id = homeEntryId;
    }

    if (awayEntryId !== baseline.awayEntryId) {
      payload.away_entry_id = awayEntryId;
    }

    if (!homeEntryId && homePlaceholderTouched) {
      const trimmedHomeLabel = homePlaceholder.trim();
      payload.home_label = trimmedHomeLabel.length > 0 ? trimmedHomeLabel : "";
    }

    if (!awayEntryId && awayPlaceholderTouched) {
      const trimmedAwayLabel = awayPlaceholder.trim();
      payload.away_label = trimmedAwayLabel.length > 0 ? trimmedAwayLabel : "";
    }

    return payload;
  }

  function addEventsToPayload(
    payload: components["schemas"]["UpdateMatchRequest"],
    events: MatchEventInput[],
  ) {
    payload.events = events;
    if (eventsBaseline) {
      payload.expected = {
        ...payload.expected,
        events: toEventInputs(eventsBaseline),
      };
    }
  }

  function addEventRow() {
    const draft = createEventDraft();
    setEventRows((prev) => [...prev, draft]);
    setEventsDirty(true);
  }

  function addGoalRow(side: MatchEventSide) {
    const draft = createEventDraft({ teamSide: side, eventType: "goal" });
    const nextLoggedCount =
      (side === "home" ? loggedGoals.home : loggedGoals.away) + 1;
    setEventRows((prev) => [...prev, draft]);
    setEventsDirty(true);
    setPendingEventFocusId(draft.id);

    // Keep scoreboard in sync when adding goals past the current tally
    const currentSideScore = side === "home" ? homeScore : awayScore;
    if (nextLoggedCount > currentSideScore) {
      applyScoreChange(side, nextLoggedCount);
    }
  }

  function removeEventRow(id: string) {
    setEventRows((prev) => prev.filter((row) => row.id !== id));
    setEventsDirty(true);
  }

  async function resolveEventInputs(): Promise<MatchEventInput[] | null> {
    setEventsError(null);
    if (!homeEntryId || !awayEntryId) {
      setEventsError("Velg hjemme- og bortelag før du registrerer hendelser.");
      return null;
    }
    if (!homeSquadId || !awaySquadId) {
      setEventsError("Troppene er ikke klare enda. Prøv igjen om litt.");
      return null;
    }
    if (homeEntryId === awayEntryId) {
      setEventsError("Hjemmelag og bortelag kan ikke være det samme.");
      return null;
    }

    try {
      const homeMemberMap = new Map(
        homeSquadMembers
          .filter((member) => member.membership_id)
          .map((member) => [member.membership_id as string, member.id]),
      );
      const awayMemberMap = new Map(
        awaySquadMembers
          .filter((member) => member.membership_id)
          .map((member) => [member.membership_id as string, member.id]),
      );

      const resolvedEvents: MatchEventInput[] = [];

      for (const row of eventRows) {
        const minuteInput = row.minute.trim();
        const minute = minuteInput ? parseMinute(row.minute) : null;
        if (minuteInput && minute === null) {
          throw new Error("Oppgi et gyldig minutt når det er fylt inn.");
        }

        const stoppageTime = parseMinute(row.stoppageTime);
        if (row.stoppageTime.trim() && stoppageTime === null) {
          throw new Error("Oppgi et gyldig tillegg for alle hendelser.");
        }
        const membershipId = row.membershipId.trim();
        let squadMemberId = row.squadMemberId;

        if (membershipId) {
          const isOpponent = row.eventType === "own_goal";
          const effectiveSide = isOpponent
            ? row.teamSide === "home"
              ? "away"
              : "home"
            : row.teamSide;

          const memberMap =
            effectiveSide === "home" ? homeMemberMap : awayMemberMap;
          const squadId = effectiveSide === "home" ? homeSquadId : awaySquadId;
          const existing = memberMap.get(membershipId);
          if (existing) {
            squadMemberId = existing;
          } else {
            const created = await addSquadMember(squadId, {
              membership_id: membershipId,
            });
            memberMap.set(membershipId, created.id);
            squadMemberId = created.id;
          }
        }

        resolvedEvents.push({
          team_side: row.teamSide,
          event_type: row.eventType,
          minute: minute ?? 0,
          stoppage_time: stoppageTime ?? undefined,
          squad_member_id: squadMemberId ?? undefined,
        });
      }

      return resolvedEvents;
    } catch (error) {
      setEventsError(
        error instanceof Error ? error.message : "Kunne ikke lagre hendelsene.",
      );
      return null;
    }
  }

  function markAsSaved() {
    // «Lagre og neste» may already have moved the form to another match.
    if (lastMatchIdRef.current === match.id) {
      setBaseline(formValues);
    }
  }

  async function saveWithHandler(
    handler: (
      payload: components["schemas"]["UpdateMatchRequest"],
    ) => Promise<boolean>,
  ) {
    setMatchError(null);
    const hasHomeEntry = homeEntryId.trim().length > 0;
    const hasAwayEntry = awayEntryId.trim().length > 0;
    const teamsChanged =
      homeEntryId !== baseline.homeEntryId ||
      awayEntryId !== baseline.awayEntryId;
    if (teamsChanged) {
      if (
        !hasHomeEntry &&
        !hasAwayEntry &&
        !homePlaceholder.trim() &&
        !awayPlaceholder.trim()
      ) {
        setMatchError(
          "Legg inn minst ett lag eller visningsnavn før du lagrer.",
        );
        return;
      }
      if (hasHomeEntry && hasAwayEntry && homeEntryId === awayEntryId) {
        setMatchError("Hjemmelag og bortelag kan ikke være det samme.");
        return;
      }
    }

    const optionalScores = resolveOptionalScoresForPayload();
    if (!optionalScores) {
      return;
    }

    const shouldSaveEvents = eventsDirty;
    let resolvedEvents: MatchEventInput[] | null = null;

    try {
      if (shouldSaveEvents) {
        setEventsSaving(true);
        resolvedEvents = await resolveEventInputs();
        if (!resolvedEvents) {
          return;
        }
      }

      const payload = buildMatchPayload(optionalScores);
      if (resolvedEvents) {
        addEventsToPayload(payload, resolvedEvents);
      }

      const didSave = await handler(payload);
      if (didSave) {
        markAsSaved();
      }
      if (didSave && resolvedEvents) {
        setEventsDirty(false);
      }
    } finally {
      if (shouldSaveEvents) {
        setEventsSaving(false);
      }
    }
  }

  async function handleSaveMatch() {
    await saveWithHandler(onSave);
  }

  const saveMatchRef = useRef(handleSaveMatch);
  saveMatchRef.current = handleSaveMatch;

  // Keyboard shortcut: Cmd/Ctrl + Enter saves match & events immediately
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
        if (isSaving || isDeleting || eventsSaving) return;
        event.preventDefault();
        void saveMatchRef.current();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [eventsSaving, isDeleting, isSaving]);

  async function handleSaveEvents() {
    const optionalScores = resolveOptionalScoresForPayload();
    if (!optionalScores) {
      return;
    }

    setEventsSaving(true);

    try {
      const resolvedEvents = await resolveEventInputs();
      if (!resolvedEvents) {
        return;
      }

      const payload = buildMatchPayload(optionalScores);
      addEventsToPayload(payload, resolvedEvents);

      const didSave = await onSave(payload);
      if (!didSave) {
        throw new Error("Kunne ikke lagre hendelsene.");
      }
      markAsSaved();
      setEventsDirty(false);
    } catch (error) {
      setEventsError(
        error instanceof Error ? error.message : "Kunne ikke lagre hendelsene.",
      );
    } finally {
      setEventsSaving(false);
    }
  }

  async function handleDeleteMatch() {
    const didDelete = await onDelete();
    if (didDelete) {
      setDeleteDialogOpen(false);
      onClose?.();
    }
  }

  const kickoffText =
    match.kickoff_at && Number.isFinite(new Date(match.kickoff_at).getTime())
      ? KICKOFF_FORMATTER.format(new Date(match.kickoff_at))
      : "Tidspunkt ikke satt";

  const goalsMatchScore =
    loggedGoals.home === homeScore && loggedGoals.away === awayScore;

  return (
    <article className="max-h-full space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4">
        <div className="space-y-0.5">
          <p className="text-xs font-semibold text-primary">{matchLabel}</p>
          <h2 className="font-display text-lg font-bold text-foreground">
            {homeLabel} – {awayLabel}
          </h2>
          <p className="text-xs text-muted-foreground tabular-nums">
            {kickoffText}
            {match.venue_name ? ` · ${match.venue_name}` : ""}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {eventsDirty ? (
            <Badge variant="warning">Ulagrede hendelser</Badge>
          ) : null}
          <Badge
            variant={
              status === "in_progress"
                ? "destructive"
                : status === "finalized"
                  ? "success"
                  : status === "disputed"
                    ? "warning"
                    : "outline"
            }
          >
            {statusLabel(status)}
          </Badge>
        </div>
      </header>

      {matchError ? (
        <div
          role="alert"
          className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          {matchError}
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
        {/* LEFT COLUMN: Matchday Result & Status first, secondary details collapsible */}
        <div className="space-y-5">
          {/* Scoreboard with tactile steppers */}
          <div className="space-y-3">
            <h3 className="font-display text-sm font-semibold text-foreground">
              Resultat
            </h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-2 rounded-xl border border-border bg-muted/30 p-3.5">
                <div>
                  <p className="text-xs font-medium text-muted-foreground">
                    Hjemmelag
                  </p>
                  <p className="truncate text-sm font-semibold text-foreground">
                    {homeLabel}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-10 w-10 shrink-0 px-0"
                    disabled={homeScore <= 0}
                    onClick={() => applyScoreChange("home", homeScore - 1)}
                    aria-label={`Reduser mål for ${homeLabel}`}
                  >
                    <Minus className="h-4 w-4" aria-hidden="true" />
                  </Button>
                  <input
                    aria-label={`Mål ${homeLabel}`}
                    type="number"
                    min="0"
                    value={homeScore}
                    onChange={(event) =>
                      handleScoreChange("home", event.target.value)
                    }
                    className="h-10 min-w-0 flex-1 rounded-lg border border-input bg-card px-2 text-center font-display text-xl font-bold tabular-nums focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30"
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-10 w-10 shrink-0 px-0"
                    onClick={() => applyScoreChange("home", homeScore + 1)}
                    aria-label={`Øk mål for ${homeLabel}`}
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </div>
              </div>

              <div className="space-y-2 rounded-xl border border-border bg-muted/30 p-3.5">
                <div>
                  <p className="text-xs font-medium text-muted-foreground">
                    Bortelag
                  </p>
                  <p className="truncate text-sm font-semibold text-foreground">
                    {awayLabel}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-10 w-10 shrink-0 px-0"
                    disabled={awayScore <= 0}
                    onClick={() => applyScoreChange("away", awayScore - 1)}
                    aria-label={`Reduser mål for ${awayLabel}`}
                  >
                    <Minus className="h-4 w-4" aria-hidden="true" />
                  </Button>
                  <input
                    aria-label={`Mål ${awayLabel}`}
                    type="number"
                    min="0"
                    value={awayScore}
                    onChange={(event) =>
                      handleScoreChange("away", event.target.value)
                    }
                    className="h-10 min-w-0 flex-1 rounded-lg border border-input bg-card px-2 text-center font-display text-xl font-bold tabular-nums focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30"
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-10 w-10 shrink-0 px-0"
                    onClick={() => applyScoreChange("away", awayScore + 1)}
                    aria-label={`Øk mål for ${awayLabel}`}
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </div>
              </div>
            </div>
          </div>

          {/* 1-click Status segmented buttons */}
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium text-foreground">
              Status
            </legend>
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
              {STATUS_OPTIONS.map((option) => {
                const isSelected = status === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => {
                      setStatus(option.value);
                      setStatusNotice(null);
                    }}
                    className={cn(
                      "min-h-9 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      isSelected
                        ? option.value === "in_progress"
                          ? "border-red-600 bg-red-600 text-white"
                          : option.value === "finalized"
                            ? "border-emerald-600 bg-emerald-600 text-white"
                            : "border-primary bg-primary text-primary-foreground"
                        : "border-border bg-card text-foreground hover:bg-muted",
                    )}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
            {statusNotice ? (
              <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                {statusNotice}
              </p>
            ) : null}
          </fieldset>

          {/* Collapsible Extra Time & Penalties */}
          <details
            open={hasOptionalScores || Boolean(optionalScoreError)}
            className="group rounded-xl border border-border bg-card"
          >
            <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 text-sm font-semibold text-foreground">
              <span>Ekstraomganger og straffespark</span>
              <ChevronDown
                className="h-4 w-4 text-muted-foreground transition-transform duration-150 group-open:rotate-180"
                aria-hidden="true"
              />
            </summary>
            <div className="space-y-3 border-t border-border p-4">
              {optionalScoreError ? (
                <p className="text-xs font-medium text-destructive">
                  {optionalScoreError}
                </p>
              ) : null}
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-2 rounded-lg border border-border bg-muted/30 p-3">
                  <p className="text-xs font-semibold text-foreground">
                    Ekstraomganger
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <label
                        htmlFor={`${idBase}-home-et`}
                        className="text-xs text-muted-foreground"
                      >
                        Hjemme
                      </label>
                      <input
                        id={`${idBase}-home-et`}
                        type="number"
                        min="0"
                        placeholder="—"
                        value={optionalScoreInputs.homeExtraTime}
                        onChange={(e) =>
                          handleOptionalScoreChange(
                            "homeExtraTime",
                            e.target.value,
                          )
                        }
                        className="h-9 w-full rounded-lg border border-input bg-card px-2 text-center text-sm font-semibold tabular-nums focus-visible:border-ring focus-visible:outline-none"
                      />
                    </div>
                    <div className="space-y-1">
                      <label
                        htmlFor={`${idBase}-away-et`}
                        className="text-xs text-muted-foreground"
                      >
                        Borte
                      </label>
                      <input
                        id={`${idBase}-away-et`}
                        type="number"
                        min="0"
                        placeholder="—"
                        value={optionalScoreInputs.awayExtraTime}
                        onChange={(e) =>
                          handleOptionalScoreChange(
                            "awayExtraTime",
                            e.target.value,
                          )
                        }
                        className="h-9 w-full rounded-lg border border-input bg-card px-2 text-center text-sm font-semibold tabular-nums focus-visible:border-ring focus-visible:outline-none"
                      />
                    </div>
                  </div>
                </div>

                <div className="space-y-2 rounded-lg border border-border bg-muted/30 p-3">
                  <p className="text-xs font-semibold text-foreground">
                    Straffespark
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <label
                        htmlFor={`${idBase}-home-p`}
                        className="text-xs text-muted-foreground"
                      >
                        Hjemme
                      </label>
                      <input
                        id={`${idBase}-home-p`}
                        type="number"
                        min="0"
                        placeholder="—"
                        value={optionalScoreInputs.homePenalties}
                        onChange={(e) =>
                          handleOptionalScoreChange(
                            "homePenalties",
                            e.target.value,
                          )
                        }
                        className="h-9 w-full rounded-lg border border-input bg-card px-2 text-center text-sm font-semibold tabular-nums focus-visible:border-ring focus-visible:outline-none"
                      />
                    </div>
                    <div className="space-y-1">
                      <label
                        htmlFor={`${idBase}-away-p`}
                        className="text-xs text-muted-foreground"
                      >
                        Borte
                      </label>
                      <input
                        id={`${idBase}-away-p`}
                        type="number"
                        min="0"
                        placeholder="—"
                        value={optionalScoreInputs.awayPenalties}
                        onChange={(e) =>
                          handleOptionalScoreChange(
                            "awayPenalties",
                            e.target.value,
                          )
                        }
                        className="h-9 w-full rounded-lg border border-input bg-card px-2 text-center text-sm font-semibold tabular-nums focus-visible:border-ring focus-visible:outline-none"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </details>

          {/* Collapsible Match Setup & Schedule Details (auto-open if teams missing) */}
          <details
            open={missingTeams}
            className="group rounded-xl border border-border bg-card"
          >
            <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 text-sm font-semibold text-foreground">
              <span>Kampoppsett og detaljer (lag, tid, arena)</span>
              <ChevronDown
                className="h-4 w-4 text-muted-foreground transition-transform duration-150 group-open:rotate-180"
                aria-hidden="true"
              />
            </summary>
            <div className="space-y-4 border-t border-border p-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label
                    htmlFor={`${idBase}-home-entry`}
                    className="text-xs font-medium text-muted-foreground"
                  >
                    Hjemmelag
                  </label>
                  <select
                    id={`${idBase}-home-entry`}
                    value={homeEntryId}
                    onChange={(event) => {
                      const nextValue = event.target.value;
                      setHomeEntryId(nextValue);
                      if (nextValue) {
                        setHomePlaceholder("");
                        setHomePlaceholderTouched(false);
                      }
                    }}
                    className="min-h-10 w-full rounded-lg border border-input bg-card px-3 py-2 text-sm focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30"
                  >
                    <option value="">Velg lag</option>
                    {entries.map((entry) => (
                      <option key={entry.entry.id} value={entry.entry.id}>
                        {entry.team.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor={`${idBase}-away-entry`}
                    className="text-xs font-medium text-muted-foreground"
                  >
                    Bortelag
                  </label>
                  <select
                    id={`${idBase}-away-entry`}
                    value={awayEntryId}
                    onChange={(event) => {
                      const nextValue = event.target.value;
                      setAwayEntryId(nextValue);
                      if (nextValue) {
                        setAwayPlaceholder("");
                        setAwayPlaceholderTouched(false);
                      }
                    }}
                    className="min-h-10 w-full rounded-lg border border-input bg-card px-3 py-2 text-sm focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30"
                  >
                    <option value="">Velg lag</option>
                    {entries.map((entry) => (
                      <option key={entry.entry.id} value={entry.entry.id}>
                        {entry.team.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {!homeEntryId || !awayEntryId ? (
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label
                      htmlFor={`${idBase}-home-placeholder`}
                      className="text-xs font-medium text-muted-foreground"
                    >
                      Hjemmelag visningsnavn
                    </label>
                    <input
                      id={`${idBase}-home-placeholder`}
                      value={homePlaceholder}
                      onChange={(event) => {
                        setHomePlaceholder(event.target.value);
                        setHomePlaceholderTouched(true);
                      }}
                      placeholder="Vises når lag ikke er satt"
                      disabled={Boolean(homeEntryId)}
                      className="min-h-10 w-full rounded-lg border border-input bg-card px-3 py-2 text-sm focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30 disabled:cursor-not-allowed disabled:opacity-60"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label
                      htmlFor={`${idBase}-away-placeholder`}
                      className="text-xs font-medium text-muted-foreground"
                    >
                      Bortelag visningsnavn
                    </label>
                    <input
                      id={`${idBase}-away-placeholder`}
                      value={awayPlaceholder}
                      onChange={(event) => {
                        setAwayPlaceholder(event.target.value);
                        setAwayPlaceholderTouched(true);
                      }}
                      placeholder="Vises når lag ikke er satt"
                      disabled={Boolean(awayEntryId)}
                      className="min-h-10 w-full rounded-lg border border-input bg-card px-3 py-2 text-sm focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30 disabled:cursor-not-allowed disabled:opacity-60"
                    />
                  </div>
                </div>
              ) : null}

              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <label
                    htmlFor={`${idBase}-code`}
                    className="text-xs font-medium text-muted-foreground"
                  >
                    Kampkode
                  </label>
                  <input
                    id={`${idBase}-code`}
                    value={code}
                    onChange={(event) => setCode(event.target.value)}
                    placeholder="Valgfritt"
                    className="min-h-10 w-full rounded-lg border border-input bg-card px-3 py-2 text-sm focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30"
                  />
                </div>
                <div className="space-y-1.5">
                  <label
                    htmlFor={`${idBase}-kickoff`}
                    className="text-xs font-medium text-muted-foreground"
                  >
                    Tidspunkt
                  </label>
                  <input
                    id={`${idBase}-kickoff`}
                    type="datetime-local"
                    value={kickoffAt}
                    onChange={(event) => setKickoffAt(event.target.value)}
                    className="min-h-10 w-full rounded-lg border border-input bg-card px-2.5 py-2 text-sm focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30"
                  />
                </div>
                <div className="space-y-1.5">
                  <label
                    htmlFor={`${idBase}-venue`}
                    className="text-xs font-medium text-muted-foreground"
                  >
                    Arena
                  </label>
                  <select
                    id={`${idBase}-venue`}
                    value={venueId}
                    onChange={(event) => setVenueId(event.target.value)}
                    className="min-h-10 w-full rounded-lg border border-input bg-card px-2.5 py-2 text-sm focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30"
                  >
                    <option value="">Ingen arena</option>
                    {venues.map((venue) => (
                      <option key={venue.id} value={venue.id}>
                        {venue.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          </details>
        </div>

        {/* RIGHT COLUMN: Goalscorers & Match Events */}
        <div className="space-y-4 lg:border-l lg:border-border lg:pl-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-sm font-semibold text-foreground">
              Hendelser og målscorere
            </h3>
            {homeScore > 0 || awayScore > 0 || eventRows.length > 0 ? (
              <span
                className={cn(
                  "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium tabular-nums",
                  goalsMatchScore
                    ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                    : "bg-amber-500/15 text-amber-800 dark:text-amber-300",
                )}
              >
                {goalsMatchScore ? (
                  <Check className="h-3 w-3" aria-hidden="true" />
                ) : null}
                Målhendelser: {loggedGoals.home}–{loggedGoals.away}
              </span>
            ) : null}
          </div>

          <div className="space-y-4">
            {eventsLoading ? (
              <p className="py-4 text-center text-sm text-muted-foreground">
                Laster tropper og hendelser …
              </p>
            ) : eventsLoadError ? (
              <div
                role="alert"
                className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive"
              >
                {eventsLoadError}
              </div>
            ) : (
              <>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => addGoalRow("home")}
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-emerald-600/30 bg-emerald-600/10 px-3 py-1.5 text-xs font-semibold text-emerald-700 transition-colors hover:bg-emerald-600/20 dark:text-emerald-300"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    Mål {homeLabel}
                  </button>
                  <button
                    type="button"
                    onClick={() => addGoalRow("away")}
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-emerald-600/30 bg-emerald-600/10 px-3 py-1.5 text-xs font-semibold text-emerald-700 transition-colors hover:bg-emerald-600/20 dark:text-emerald-300"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    Mål {awayLabel}
                  </button>
                  <button
                    type="button"
                    onClick={addEventRow}
                    className="inline-flex min-h-9 items-center rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-muted"
                  >
                    Annen hendelse
                  </button>
                </div>

                {eventsNotice ? (
                  <p
                    role="alert"
                    className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-900 dark:text-amber-200"
                  >
                    {eventsNotice}
                  </p>
                ) : null}

                {eventRows.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-border py-6 text-center text-xs text-muted-foreground">
                    Ingen hendelser registrert. Klikk «+ Mål» over for rask
                    registrering av målscorer.
                  </p>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-border">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-border bg-muted/40 text-muted-foreground">
                          <th className="px-2.5 py-2 font-semibold">Side</th>
                          <th className="px-2 py-2 font-semibold">Type</th>
                          <th className="px-2 py-2 font-semibold">Spiller</th>
                          <th className="px-2 py-2 font-semibold">Min</th>
                          <th className="px-2.5 py-2 text-right font-semibold">
                            Fjern
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {eventRows.map((row) => (
                          <tr key={row.id} className="bg-card">
                            <td className="px-2.5 py-2">
                              <select
                                aria-label="Lag"
                                value={row.teamSide}
                                onChange={(e) =>
                                  updateEventRow(row.id, {
                                    teamSide: e.target.value as MatchEventSide,
                                    membershipId: "",
                                    squadMemberId: null,
                                  })
                                }
                                className="h-8 rounded-md border border-input bg-card px-1.5 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                              >
                                <option value="home">Hjemme</option>
                                <option value="away">Borte</option>
                              </select>
                            </td>
                            <td className="px-2 py-2">
                              <select
                                aria-label="Hendelsestype"
                                value={row.eventType}
                                onChange={(e) =>
                                  updateEventRow(row.id, {
                                    eventType: e.target.value as MatchEventType,
                                  })
                                }
                                className="h-8 rounded-md border border-input bg-card px-1.5 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                              >
                                <option value="goal">Mål</option>
                                <option value="penalty_goal">Straffemål</option>
                                <option value="own_goal">Selvmål</option>
                                <option value="assist">Assist</option>
                                <option value="yellow_card">Gult</option>
                                <option value="red_card">Rødt</option>
                              </select>
                            </td>
                            <td className="px-2 py-2">
                              <div className="flex items-center gap-1.5">
                                <select
                                  id={`${idBase}-player-${row.id}`}
                                  aria-label="Spiller"
                                  value={row.membershipId}
                                  onChange={(e) =>
                                    updateEventRow(row.id, {
                                      membershipId: e.target.value,
                                      squadMemberId: null,
                                    })
                                  }
                                  className="h-8 max-w-[170px] flex-1 rounded-md border border-input bg-card px-1.5 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                >
                                  <option value="">
                                    Velg spiller (valgfritt)
                                  </option>
                                  {(row.eventType === "own_goal"
                                    ? row.teamSide === "home"
                                      ? awayRosterOptions
                                      : homeRosterOptions
                                    : row.teamSide === "home"
                                      ? homeRosterOptions
                                      : awayRosterOptions
                                  ).map((opt) => (
                                    <option key={opt.value} value={opt.value}>
                                      {opt.label}
                                    </option>
                                  ))}
                                </select>
                                {row.membershipId &&
                                  (() => {
                                    const options =
                                      row.eventType === "own_goal"
                                        ? row.teamSide === "home"
                                          ? awayRosterOptions
                                          : homeRosterOptions
                                        : row.teamSide === "home"
                                          ? homeRosterOptions
                                          : awayRosterOptions;
                                    const selected = options.find(
                                      (o) => o.value === row.membershipId,
                                    );
                                    return selected?.warning ? (
                                      <div
                                        title={selected.warning}
                                        className="text-amber-500"
                                      >
                                        <AlertTriangle className="h-3.5 w-3.5" />
                                      </div>
                                    ) : null;
                                  })()}
                              </div>
                            </td>
                            <td className="px-2 py-2">
                              <div className="flex items-center gap-1">
                                <input
                                  aria-label="Minutt"
                                  type="number"
                                  min="0"
                                  value={row.minute}
                                  onChange={(e) =>
                                    updateEventRow(row.id, {
                                      minute: e.target.value,
                                    })
                                  }
                                  className="h-8 w-11 rounded-md border border-input bg-card px-1 text-center text-xs tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                />
                                <span className="text-muted-foreground">+</span>
                                <input
                                  aria-label="Tilleggsminutter"
                                  type="number"
                                  min="0"
                                  value={row.stoppageTime}
                                  onChange={(e) =>
                                    updateEventRow(row.id, {
                                      stoppageTime: e.target.value,
                                    })
                                  }
                                  className="h-8 w-9 rounded-md border border-input bg-card px-1 text-center text-xs tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                />
                              </div>
                            </td>
                            <td className="px-2.5 py-2 text-right">
                              <button
                                type="button"
                                onClick={() => removeEventRow(row.id)}
                                className="font-medium text-destructive hover:underline"
                              >
                                Slett
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {eventsError ? (
                  <p className="text-xs font-medium text-destructive">
                    {eventsError}
                  </p>
                ) : null}

                {eventsDirty ? (
                  <div className="flex items-center justify-between gap-2 rounded-lg border border-border bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
                    <span>Hendelser lagres automatisk med «Lagre kamp».</span>
                    <Button
                      type="button"
                      onClick={handleSaveEvents}
                      disabled={eventsSaving || isSaving}
                      size="sm"
                      variant="outline"
                    >
                      {eventsSaving ? "Lagrer …" : "Lagre hendelser nå"}
                    </Button>
                  </div>
                ) : null}
              </>
            )}
          </div>
        </div>
      </div>

      {/* Unified Matchday Action Footer */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-5">
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            onClick={() => void handleSaveMatch()}
            disabled={isSaving || isDeleting || eventsSaving}
            size="sm"
          >
            {isSaving || eventsSaving ? "Lagrer …" : "Lagre kamp"}
          </Button>
          {hasNextMatch && onSaveAndNext ? (
            <Button
              type="button"
              variant="accent"
              onClick={() => void saveWithHandler(onSaveAndNext)}
              disabled={isSaving || isDeleting || eventsSaving}
              size="sm"
            >
              <span>Lagre og neste</span>
              <ArrowRight className="ml-1.5 h-4 w-4" aria-hidden="true" />
            </Button>
          ) : null}
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={isSaving || isDeleting || eventsSaving}
            size="sm"
          >
            Lukk
          </Button>
          <span className="hidden text-xs text-muted-foreground sm:inline">
            Ctrl/⌘ + Enter for å lagre
          </span>
        </div>
        <Button
          type="button"
          variant="destructive"
          onClick={() => setDeleteDialogOpen(true)}
          disabled={isSaving || isDeleting || eventsSaving}
          size="sm"
        >
          Slett kamp
        </Button>
      </div>

      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Slett kamp?</AlertDialogTitle>
            <AlertDialogDescription>
              Er du sikker på at du vil slette kampen mellom{" "}
              <span className="font-semibold">{homeLabel}</span> og{" "}
              <span className="font-semibold">{awayLabel}</span>? Denne
              handlingen kan ikke angres.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Avbryt</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={handleDeleteMatch}
            >
              Slett kamp
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </article>
  );
}
