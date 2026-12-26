"use client";

import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import {
  fetchPublicScoreboard,
  publicScoreboardQueryKey,
} from "@/lib/api/scoreboard-client";
import {
  fromApiScoreboardPayload,
  type ScoreboardData,
  type ScoreboardEntry,
} from "@/modules/public/scoreboard-types";

const DEFAULT_MAX_POLLING_AGE_MS = 1000 * 60 * 60 * 18;

type UseScoreboardPollOptions = {
  competitionSlug: string;
  editionSlug: string;
  initialData: ScoreboardData;
  maxPollingAgeMs?: number;
};

export function useScoreboardPoll(options: UseScoreboardPollOptions) {
  const { competitionSlug, editionSlug, initialData, maxPollingAgeMs } =
    options;
  const entryDirectory = useRef(
    new Map<string, ScoreboardEntry>(
      initialData.entries.map((entry) => [entry.id, entry]),
    ),
  );
  const openedAt = useRef(Date.now());
  const [isWindowVisible, setIsWindowVisible] = useState(true);

  useEffect(() => {
    if (typeof document === "undefined" || typeof window === "undefined") {
      return;
    }

    const updateVisibility = () => {
      setIsWindowVisible(document.visibilityState === "visible");
    };

    updateVisibility();
    document.addEventListener("visibilitychange", updateVisibility);
    window.addEventListener("pagehide", updateVisibility);
    window.addEventListener("pageshow", updateVisibility);

    return () => {
      document.removeEventListener("visibilitychange", updateVisibility);
      window.removeEventListener("pagehide", updateVisibility);
      window.removeEventListener("pageshow", updateVisibility);
    };
  }, []);

  const query = useQuery({
    queryKey: publicScoreboardQueryKey(competitionSlug, editionSlug),
    queryFn: async ({ signal }) => {
      const payload = await fetchPublicScoreboard(
        competitionSlug,
        editionSlug,
        { signal },
      );
      const parsed = fromApiScoreboardPayload(payload);
      mergeEntryDirectory(entryDirectory.current, parsed);
      return {
        ...parsed,
        entries: Array.from(entryDirectory.current.values()),
      };
    },
    initialData,
    refetchInterval: (query) => {
      const maxAge =
        maxPollingAgeMs === undefined
          ? DEFAULT_MAX_POLLING_AGE_MS
          : maxPollingAgeMs;
      const hasExceededMaxAge = Date.now() - openedAt.current >= maxAge;
      if (!isWindowVisible || hasExceededMaxAge) {
        return false;
      }

      const rotation =
        query.state.data?.edition.scoreboardRotationSeconds ??
        initialData.edition.scoreboardRotationSeconds;
      return Math.max(rotation * 1000, 2000);
    },
    refetchOnMount: "always",
    staleTime: 0,
    refetchOnWindowFocus: false,
    refetchIntervalInBackground: false,
  });

  return query;
}

function mergeEntryDirectory(
  directory: Map<string, ScoreboardEntry>,
  data: ScoreboardData,
) {
  for (const entry of data.entries) {
    const existing = directory.get(entry.id);
    directory.set(entry.id, existing ? { ...existing, ...entry } : entry);
  }

  for (const match of data.matches) {
    if (match.home.entryId) {
      const existing = directory.get(match.home.entryId);
      directory.set(
        match.home.entryId,
        existing
          ? { ...existing, name: match.home.name }
          : { id: match.home.entryId, name: match.home.name },
      );
    }
    if (match.away.entryId) {
      const existing = directory.get(match.away.entryId);
      directory.set(
        match.away.entryId,
        existing
          ? { ...existing, name: match.away.name }
          : { id: match.away.entryId, name: match.away.name },
      );
    }
  }
}
