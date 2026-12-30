"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Search, UserPlus, X } from "lucide-react";
import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { fetchEditionEntries } from "@/lib/api/entries-client";
import {
  addSquadMember,
  ensureEntrySquad,
  entrySquadQueryKey,
  fetchSquadDetails,
  importSquadMembers,
  removeSquadMember,
  type SquadMember,
  setEntrySquadLock,
  updateSquadMember,
} from "@/lib/api/squads-client";
import {
  fetchTeamRoster,
  type TeamMember,
  teamRosterQueryKey,
  updateTeam,
} from "@/lib/api/teams-client";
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
import { Card, CardContent, CardHeader, CardTitle } from "@/ui/components/card";
import { Input } from "@/ui/components/input";
import { Label } from "@/ui/components/label";
import { describeEvents, PlayerListDialog } from "./player-list-dialog";

const DEADLINE_FORMATTER = new Intl.DateTimeFormat("nb-NO", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Europe/Oslo",
});

function formatDeadline(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return null;
  return DEADLINE_FORMATTER.format(parsed);
}

type SquadManagerProps = {
  editionId: string;
  teamId: string;
};

export function SquadManager({ editionId, teamId }: SquadManagerProps) {
  const queryClient = useQueryClient();
  const firstNameRef = useRef<HTMLInputElement>(null);

  const [editingMemberId, setEditingMemberId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<{
    jerseyNumber: string;
    position: string;
  }>({ jerseyNumber: "", position: "" });

  const [memberToRemove, setMemberToRemove] = useState<SquadMember | null>(
    null,
  );
  const [showAddForm, setShowAddForm] = useState(false);
  const [rosterSearch, setRosterSearch] = useState("");
  const [isEditingTeamName, setIsEditingTeamName] = useState(false);
  const [editedTeamName, setEditedTeamName] = useState("");
  const [teamNameError, setTeamNameError] = useState<string | null>(null);
  const [newPlayerForm, setNewPlayerForm] = useState({
    firstName: "",
    lastName: "",
    preferredName: "",
    jerseyNumber: "",
    position: "",
  });

  // 1. Fetch entries to find the one for this team/edition
  const entriesQuery = useQuery({
    queryKey: ["edition", editionId, "entries"],
    queryFn: ({ signal }) => fetchEditionEntries(editionId, { signal }),
  });

  const entry = useMemo(() => {
    return entriesQuery.data?.find((e) => e.team.id === teamId);
  }, [entriesQuery.data, teamId]);

  const entryId = entry?.entry.id;

  // 2. Ensure squad exists and fetch members
  const squadQuery = useQuery({
    queryKey: entryId ? entrySquadQueryKey(entryId) : ["squad", "none"],
    queryFn: ({ signal }) =>
      entryId ? ensureEntrySquad(entryId, { signal }) : Promise.reject(),
    enabled: !!entryId,
  });

  const squadId = squadQuery.data?.id;

  const squadMembersQuery = useQuery({
    queryKey: squadId
      ? ["squad", squadId, "members"]
      : ["squad", "none", "members"],
    queryFn: ({ signal }) =>
      squadId
        ? fetchSquadDetails(squadId, { signal })
        : Promise.resolve({
            members: [],
            locked_at: null,
            edit_policy: undefined,
          }),
    enabled: !!squadId,
  });

  // 3. Fetch team roster (the "Stall")
  const rosterQuery = useQuery({
    queryKey: teamRosterQueryKey(teamId),
    queryFn: ({ signal }) => fetchTeamRoster(teamId, { signal }),
  });

  const roster =
    rosterQuery.data?.members.filter((m) => m.status === "active") ?? [];
  const squadMembers = squadMembersQuery.data?.members ?? [];
  const editPolicy =
    squadMembersQuery.data?.edit_policy ?? rosterQuery.data?.edit_policy;
  const isAdmin = editPolicy?.is_admin ?? false;
  const isLockedForManager = editPolicy?.is_locked_for_manager ?? false;
  const canModifyExisting = editPolicy ? editPolicy.can_modify : true;
  const canRenameTeam = editPolicy ? editPolicy.can_rename : canModifyExisting;
  const formattedRenameDeadline = formatDeadline(
    editPolicy?.rename_deadline_at,
  );
  const currentTeamName =
    rosterQuery.data?.team.name ?? entry?.team.name ?? "Laster...";
  const squadLockedAt =
    squadMembersQuery.data?.locked_at ?? squadQuery.data?.locked_at ?? null;
  const isManuallyLocked = Boolean(squadLockedAt);

  const membersInSquadIds = new Set(squadMembers.map((m) => m.membership_id));
  // Coaches and staff can be added one by one, but are not missing players.
  const missingPlayers = squadMembersQuery.data
    ? roster.filter(
        (m) => m.role === "player" && !membersInSquadIds.has(m.membership_id),
      )
    : [];
  const filteredRoster = useMemo(() => {
    const trimmed = rosterSearch.trim().toLowerCase();
    if (!trimmed) return roster;
    return roster.filter((m) => {
      /* biome-ignore lint/suspicious/noExplicitAny: roster types not yet updated for person */
      const person = m.person as any;
      const fullName = `${person?.first_name ?? ""} ${person?.last_name ?? ""}`
        .trim()
        .toLowerCase();
      return fullName.includes(trimmed);
    });
  }, [roster, rosterSearch]);

  // Mutations
  const renameTeamMutation = useMutation({
    mutationFn: (name: string) => updateTeam(teamId, { name }),
    onSuccess: () => {
      setIsEditingTeamName(false);
      setTeamNameError(null);
      void queryClient.invalidateQueries({
        queryKey: ["edition", editionId, "entries"],
      });
      void queryClient.invalidateQueries({
        queryKey: teamRosterQueryKey(teamId),
      });
      toast.success("Lagnavn oppdatert.");
    },
    onError: (err) => {
      const message =
        err instanceof Error
          ? err.message
          : "Kunne ikke oppdatere lagnavnet. Prøv igjen.";
      setTeamNameError(message);
      toast.error(message);
    },
  });

  const handleSaveTeamName = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = editedTeamName.trim();
    if (!trimmed) {
      setTeamNameError("Lagnavnet kan ikke være tomt.");
      return;
    }
    renameTeamMutation.mutate(trimmed);
  };

  const addAllMutation = useMutation({
    mutationFn: (membershipIds: string[]) =>
      /* biome-ignore lint/style/noNonNullAssertion: players are only missing when the squad is loaded */
      importSquadMembers(squadId!, {
        players: membershipIds.map((id) => ({ membership_id: id })),
        remove: [],
      }),
    onSuccess: ({ added }) => {
      void queryClient.invalidateQueries({
        queryKey: ["squad", squadId, "members"],
      });
      toast.success(
        `${added} ${added === 1 ? "spiller" : "spillere"} lagt til i troppen.`,
      );
    },
    onError: (err) => {
      toast.error(
        err instanceof Error
          ? err.message
          : "Kunne ikke legge til alle spillere.",
      );
    },
  });
  const toggleLockMutation = useMutation({
    mutationFn: (nextLock: boolean) => {
      if (!entryId) {
        return Promise.reject(new Error("Mangler påmeldings-ID."));
      }
      return setEntrySquadLock(entryId, nextLock);
    },
    onSuccess: (_data, nextLock) => {
      if (entryId) {
        void queryClient.invalidateQueries({
          queryKey: entrySquadQueryKey(entryId),
        });
      }
      if (squadId) {
        void queryClient.invalidateQueries({
          queryKey: ["squad", squadId, "members"],
        });
      }
      toast.success(
        nextLock
          ? "Troppen er låst for lagleder-endringer."
          : "Troppen er låst opp.",
      );
    },
    onError: (err) => {
      toast.error(
        err instanceof Error ? err.message : "Kunne ikke endre låsestatus.",
      );
    },
  });
  const addMutation = useMutation({
    mutationFn: (membershipId: string) =>
      /* biome-ignore lint/style/noNonNullAssertion: squadId is checked by isLoading */
      addSquadMember(squadId!, { membership_id: membershipId }),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ["squad", squadId, "members"],
      });
      toast.success("Spiller lagt til i troppen.");
    },
  });

  const createAndAddMutation = useMutation({
    mutationFn: (payload: {
      team_id: string;
      person: {
        first_name: string;
        last_name: string;
        preferred_name?: string;
      };
      jersey_number?: number | null;
      position?: string | null;
    }) =>
      /* biome-ignore lint/style/noNonNullAssertion: squadId is checked by isLoading */
      addSquadMember(squadId!, payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ["squad", squadId, "members"],
      });
      void queryClient.invalidateQueries({
        queryKey: teamRosterQueryKey(teamId),
      });
      // Clear form but KEEP IT OPEN for fast entry
      setNewPlayerForm({
        firstName: "",
        lastName: "",
        preferredName: "",
        jerseyNumber: "",
        position: "",
      });
      firstNameRef.current?.focus();
      toast.success("Ny spiller opprettet og lagt i troppen.");
    },
  });

  const removeMutation = useMutation({
    mutationFn: (memberId: string) =>
      /* biome-ignore lint/style/noNonNullAssertion: squadId is checked by isLoading */
      removeSquadMember(squadId!, memberId),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ["squad", squadId, "members"],
      });
      toast.success("Spiller fjernet fra troppen.");
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({
      memberId,
      jerseyNumber,
      position,
    }: {
      memberId: string;
      jerseyNumber: number | null;
      position: string | null;
    }) =>
      /* biome-ignore lint/style/noNonNullAssertion: squadId is checked by isLoading */
      updateSquadMember(squadId!, memberId, {
        jersey_number: jerseyNumber,
        position,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ["squad", squadId, "members"],
      });
      setEditingMemberId(null);
      toast.success("Spiller oppdatert.");
    },
  });

  const handleStartEdit = (m: (typeof squadMembers)[0]) => {
    setEditingMemberId(m.id);
    setEditForm({
      jerseyNumber: m.jersey_number?.toString() ?? "",
      position: m.position ?? "",
    });
  };

  const handleSaveEdit = (memberId: string) => {
    const num = parseInt(editForm.jerseyNumber, 10);
    updateMutation.mutate({
      memberId,
      jerseyNumber: Number.isNaN(num) ? null : num,
      position: editForm.position || null,
    });
  };

  const handleCreateAndAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPlayerForm.firstName || !newPlayerForm.lastName) {
      toast.error("Fornavn og etternavn er påkrevd");
      return;
    }

    const jerseyNum = parseInt(newPlayerForm.jerseyNumber, 10);

    createAndAddMutation.mutate({
      team_id: teamId,
      person: {
        first_name: newPlayerForm.firstName,
        last_name: newPlayerForm.lastName,
        preferred_name: newPlayerForm.preferredName || undefined,
      },
      jersey_number: Number.isNaN(jerseyNum) ? null : jerseyNum,
      position: newPlayerForm.position || null,
    });
  };

  if (entriesQuery.isLoading || squadQuery.isLoading || rosterQuery.isLoading) {
    return (
      <div className="flex h-32 items-center justify-center text-sm text-muted-foreground">
        Laster tropp...
      </div>
    );
  }

  /* biome-ignore lint/suspicious/noExplicitAny: typed routes are too strict for dynamic paths */
  const rosterPath = `/dashboard/teams/${teamId}/roster` as any;

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 flex-1 space-y-1.5">
          {isEditingTeamName && canRenameTeam ? (
            <form
              onSubmit={handleSaveTeamName}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  setIsEditingTeamName(false);
                  setTeamNameError(null);
                }
              }}
              className="max-w-lg space-y-1.5"
            >
              <div className="flex flex-wrap items-center gap-2">
                <Input
                  autoFocus
                  type="text"
                  value={editedTeamName}
                  onChange={(e) => setEditedTeamName(e.target.value)}
                  className="h-9 min-w-[200px] flex-1 bg-card text-sm"
                  aria-label="Lagnavn"
                />
                <Button
                  type="submit"
                  size="sm"
                  disabled={renameTeamMutation.isPending}
                >
                  {renameTeamMutation.isPending ? "Lagrer..." : "Lagre"}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={renameTeamMutation.isPending}
                  onClick={() => {
                    setIsEditingTeamName(false);
                    setTeamNameError(null);
                  }}
                >
                  Avbryt
                </Button>
              </div>
              {teamNameError ? (
                <p className="text-xs text-destructive">{teamNameError}</p>
              ) : null}
            </form>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm font-semibold text-primary">
                {currentTeamName}
              </p>
              {canRenameTeam ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground"
                  onClick={() => {
                    setEditedTeamName(
                      rosterQuery.data?.team.name ?? entry?.team.name ?? "",
                    );
                    setTeamNameError(null);
                    setIsEditingTeamName(true);
                  }}
                >
                  <Pencil className="mr-1 h-3 w-3" aria-hidden="true" />
                  Endre lagnavn
                </Button>
              ) : !isLockedForManager ? (
                <Badge variant="warning">Lagnavn låst</Badge>
              ) : null}
            </div>
          )}
          <h1 className="font-display text-2xl font-bold tracking-tight">
            Administrer tropp
          </h1>
          <p className="text-sm text-muted-foreground">
            Velg spillere fra stallen og tildel draktnummer for denne utgaven.
          </p>
          {canRenameTeam && !isAdmin && formattedRenameDeadline ? (
            <p className="text-xs text-muted-foreground tabular-nums">
              Lagnavn kan endres frem til påmeldingsfristen:{" "}
              {formattedRenameDeadline}
            </p>
          ) : !canRenameTeam && !isLockedForManager ? (
            <p className="text-xs text-muted-foreground">
              {editPolicy?.rename_reason ??
                "Påmeldingsfristen har utløpt. Lagnavnet kan kun endres av turneringsadministrator."}
            </p>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {isAdmin && entryId ? (
            <Button
              type="button"
              variant={isManuallyLocked ? "secondary" : "outline"}
              size="sm"
              disabled={toggleLockMutation.isPending}
              onClick={() => toggleLockMutation.mutate(!isManuallyLocked)}
            >
              {toggleLockMutation.isPending
                ? "Oppdaterer..."
                : isManuallyLocked
                  ? "Lås opp tropp"
                  : "Lås tropp"}
            </Button>
          ) : null}
          <Button variant="outline" size="sm" asChild>
            <Link href={rosterPath}>Gå til stall</Link>
          </Button>
        </div>
      </header>

      {isLockedForManager ? (
        <div
          role="status"
          className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-900 dark:text-amber-200"
        >
          <p className="font-semibold">Endringer er låst for lagleder</p>
          <p className="mt-1 text-xs opacity-90">
            {editPolicy?.reason ??
              "Turneringen er i gang. Du kan fortsatt legge til nye spillere, men eksisterende spillere og detaljer kan kun endres av turneringsadministrator."}{" "}
            Turneringsadministrator varsles automatisk når nye spillere legges
            til.
          </p>
        </div>
      ) : null}

      {missingPlayers.length > 0 ? (
        <MissingPlayersNotice
          names={missingPlayers.map((m) => getRegisteredName(m.person))}
          isAdding={addAllMutation.isPending}
          onAdd={() =>
            addAllMutation.mutate(missingPlayers.map((m) => m.membership_id))
          }
        />
      ) : null}

      <div className="grid gap-8 lg:grid-cols-2">
        {/* Current Squad */}
        <Card className="border-border bg-card">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle className="font-display text-base tabular-nums">
                Tropp for denne utgaven ({squadMembers.length})
              </CardTitle>
              {squadId && squadMembersQuery.data && rosterQuery.data ? (
                <PlayerListDialog
                  squadId={squadId}
                  teamId={teamId}
                  teamName={currentTeamName}
                  squad={squadMembers.map((member) => ({
                    memberId: member.id,
                    membershipId: member.membership_id ?? null,
                    name: member.person?.full_name ?? "Ukjent spiller",
                    jerseyNumber: member.jersey_number ?? null,
                    eventCount: member.event_count ?? 0,
                  }))}
                  roster={roster.map((member) => ({
                    membershipId: member.membership_id,
                    name: getRegisteredName(member.person),
                  }))}
                  canModifyExisting={canModifyExisting}
                />
              ) : null}
            </div>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {squadMembers.length === 0 ? (
                <p className="py-4 text-center text-sm text-muted-foreground">
                  Troppen er tom. Legg til spillere fra stallen til høyre.
                </p>
              ) : (
                <div className="divide-y divide-border">
                  {[...squadMembers]
                    .sort(
                      (a, b) =>
                        (a.jersey_number ?? 999) - (b.jersey_number ?? 999),
                    )
                    .map((m) => (
                      <div
                        key={m.id}
                        className="flex items-center justify-between gap-4 py-3"
                      >
                        {editingMemberId === m.id ? (
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              handleSaveEdit(m.id);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === "Escape") {
                                setEditingMemberId(null);
                              }
                            }}
                            className="flex flex-1 items-end gap-2"
                          >
                            <div className="space-y-1">
                              <Label className="text-xs font-medium text-muted-foreground">
                                Nr
                              </Label>
                              <Input
                                autoFocus
                                className="h-9 w-16 text-sm tabular-nums"
                                value={editForm.jerseyNumber}
                                onChange={(e) =>
                                  setEditForm((prev) => ({
                                    ...prev,
                                    jerseyNumber: e.target.value,
                                  }))
                                }
                              />
                            </div>
                            <div className="flex-1 space-y-1">
                              <Label className="text-xs font-medium text-muted-foreground">
                                Posisjon
                              </Label>
                              <Input
                                className="h-9 text-sm"
                                value={editForm.position}
                                onChange={(e) =>
                                  setEditForm((prev) => ({
                                    ...prev,
                                    position: e.target.value,
                                  }))
                                }
                              />
                            </div>
                            <Button
                              type="submit"
                              size="sm"
                              className="h-9"
                              disabled={updateMutation.isPending}
                            >
                              Lagre
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              className="h-9"
                              onClick={() => setEditingMemberId(null)}
                            >
                              Avbryt
                            </Button>
                          </form>
                        ) : (
                          <>
                            <div className="flex-1">
                              <p className="text-sm font-semibold text-foreground">
                                {m.jersey_number ? (
                                  <span className="mr-1.5 font-mono text-primary">
                                    #{m.jersey_number}
                                  </span>
                                ) : null}
                                {/* biome-ignore lint/suspicious/noExplicitAny: person is joined in service but not in components types yet */}
                                {(m as any).person?.full_name ??
                                  "Ukjent spiller"}
                              </p>
                              <p className="text-xs text-muted-foreground">
                                {m.position || "Ingen posisjon"}
                              </p>
                            </div>
                            {canModifyExisting ? (
                              <div className="flex items-center gap-2">
                                <Button
                                  variant="outline"
                                  size="sm"
                                  className="h-8"
                                  onClick={() => handleStartEdit(m)}
                                >
                                  Endre
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className="h-8 text-destructive hover:bg-destructive/10"
                                  onClick={() => {
                                    if (m.event_count) {
                                      setMemberToRemove(m);
                                    } else {
                                      removeMutation.mutate(m.id);
                                    }
                                  }}
                                  disabled={removeMutation.isPending}
                                >
                                  Fjern
                                </Button>
                              </div>
                            ) : null}
                          </>
                        )}
                      </div>
                    ))}
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Available from Stall & New Player Form */}
        <div className="space-y-6">
          <Card className="border-border bg-card">
            <CardHeader className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle className="font-display text-base">
                  Stall (tilgjengelige spillere)
                </CardTitle>
                <div className="flex flex-wrap items-center gap-1.5">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="text-primary"
                    onClick={() => setShowAddForm(!showAddForm)}
                  >
                    {showAddForm ? "Lukk skjema" : "Opprett ny spiller"}
                  </Button>
                </div>
              </div>

              {roster.length > 4 ? (
                <div className="relative">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <input
                    value={rosterSearch}
                    onChange={(e) => setRosterSearch(e.target.value)}
                    placeholder="Søk i stallen..."
                    aria-label="Søk i stallen"
                    className="min-h-9 w-full rounded-lg border border-input bg-card pl-9 pr-8 py-1.5 text-sm text-foreground focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30"
                  />
                  {rosterSearch ? (
                    <button
                      type="button"
                      onClick={() => setRosterSearch("")}
                      aria-label="Tøm søk"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  ) : null}
                </div>
              ) : null}
            </CardHeader>
            <CardContent>
              {showAddForm ? (
                <form
                  onSubmit={handleCreateAndAdd}
                  className="mb-6 space-y-4 rounded-xl border border-primary/25 bg-accent/30 p-4"
                >
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1">
                      <Label htmlFor="firstName" className="text-xs">
                        Fornavn
                      </Label>
                      <Input
                        id="firstName"
                        ref={firstNameRef}
                        className="h-9 text-sm"
                        value={newPlayerForm.firstName}
                        onChange={(e) =>
                          setNewPlayerForm((prev) => ({
                            ...prev,
                            firstName: e.target.value,
                          }))
                        }
                        placeholder="Erik"
                        required
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="lastName" className="text-xs">
                        Etternavn
                      </Label>
                      <Input
                        id="lastName"
                        className="h-9 text-sm"
                        value={newPlayerForm.lastName}
                        onChange={(e) =>
                          setNewPlayerForm((prev) => ({
                            ...prev,
                            lastName: e.target.value,
                          }))
                        }
                        placeholder="Hansen"
                        required
                      />
                    </div>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1">
                      <Label htmlFor="jerseyNumber" className="text-xs">
                        Draktnummer
                      </Label>
                      <Input
                        id="jerseyNumber"
                        type="number"
                        className="h-9 text-sm tabular-nums"
                        value={newPlayerForm.jerseyNumber}
                        onChange={(e) =>
                          setNewPlayerForm((prev) => ({
                            ...prev,
                            jerseyNumber: e.target.value,
                          }))
                        }
                        placeholder="10"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="position" className="text-xs">
                        Posisjon
                      </Label>
                      <Input
                        id="position"
                        className="h-9 text-sm"
                        value={newPlayerForm.position}
                        onChange={(e) =>
                          setNewPlayerForm((prev) => ({
                            ...prev,
                            position: e.target.value,
                          }))
                        }
                        placeholder="Spiss"
                      />
                    </div>
                  </div>
                  <Button
                    type="submit"
                    size="sm"
                    className="w-full"
                    disabled={createAndAddMutation.isPending}
                  >
                    {createAndAddMutation.isPending
                      ? "Oppretter..."
                      : "Opprett og legg i tropp"}
                  </Button>
                </form>
              ) : null}

              <div className="divide-y divide-border">
                {filteredRoster.map((m) => {
                  const isInSquad = membersInSquadIds.has(m.membership_id);
                  return (
                    <div
                      key={m.membership_id}
                      className="flex items-center justify-between py-3"
                    >
                      <div>
                        <p className="text-sm font-medium text-foreground">
                          {/* biome-ignore lint/suspicious/noExplicitAny: roster types not yet updated for person */}
                          {m.person && (m.person as any).first_name}{" "}
                          {/* biome-ignore lint/suspicious/noExplicitAny: roster types not yet updated for person */}
                          {m.person && (m.person as any).last_name}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {m.role}
                        </p>
                      </div>
                      <Button
                        size="sm"
                        variant={isInSquad ? "secondary" : "default"}
                        disabled={
                          isInSquad ||
                          addMutation.isPending ||
                          addAllMutation.isPending
                        }
                        onClick={() => addMutation.mutate(m.membership_id)}
                      >
                        {isInSquad ? "Lagt til" : "Legg i tropp"}
                      </Button>
                    </div>
                  );
                })}
                {filteredRoster.length === 0 && (
                  <p className="py-4 text-center text-sm text-muted-foreground">
                    {roster.length === 0
                      ? "Ingen aktive spillere i stallen."
                      : "Ingen spillere matcher søket."}
                  </p>
                )}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      <AlertDialog
        open={memberToRemove !== null}
        onOpenChange={(open) => !open && setMemberToRemove(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Fjerne {memberToRemove?.person?.full_name ?? "spilleren"}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              {describeEvents(memberToRemove?.event_count ?? 0)}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Avbryt</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (memberToRemove) {
                  removeMutation.mutate(memberToRemove.id);
                }
              }}
            >
              Fjern spilleren
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function MissingPlayersNotice({
  names,
  isAdding,
  onAdd,
}: {
  names: string[];
  isAdding: boolean;
  onAdd: () => void;
}) {
  const isSingle = names.length === 1;
  return (
    <section
      aria-labelledby="missing-players-heading"
      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-900 dark:text-amber-200"
    >
      <div className="min-w-0 flex-1 basis-64">
        <h2 id="missing-players-heading" className="font-semibold">
          {isSingle
            ? "1 spiller i stallen er ikke i troppen"
            : `${names.length} spillere i stallen er ikke i troppen`}
        </h2>
        <p className="mt-1 text-xs opacity-90">
          {isSingle ? "Spilleren" : "Spillerne"} må legges i troppen for å få
          draktnummer i denne utgaven: {names.join(", ")}.
        </p>
      </div>
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={isAdding}
        onClick={onAdd}
      >
        <UserPlus className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
        {isAdding
          ? "Legger til..."
          : isSingle
            ? "Legg i troppen"
            : "Legg alle i troppen"}
      </Button>
    </section>
  );
}

// The full name from the roster may contain the nickname instead of the first
// name, while team sheets carry the registered name.
function getRegisteredName(person: TeamMember["person"]): string {
  const name = `${person.first_name ?? ""} ${person.last_name ?? ""}`.trim();
  return name || person.full_name;
}
