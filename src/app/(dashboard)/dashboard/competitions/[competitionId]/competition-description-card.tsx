"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import Markdown from "react-markdown";
import { toast } from "sonner";
import { apiClient, unwrapResponse } from "@/lib/api/client";
import { Button } from "@/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/ui/components/card";
import { Label } from "@/ui/components/label";

type CompetitionDescriptionCardProps = {
  competitionId: string;
  competitionSlug: string;
  initialDescription: string | null;
};

export function CompetitionDescriptionCard({
  competitionId,
  competitionSlug,
  initialDescription,
}: CompetitionDescriptionCardProps) {
  const router = useRouter();
  const [isEditing, setIsEditing] = useState(false);
  const [description, setDescription] = useState(initialDescription ?? "");
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleSave() {
    setIsSaving(true);
    setErrorMessage(null);
    try {
      const { data, error, response } = await apiClient.PATCH(
        "/api/competitions/{competition_id}",
        {
          params: { path: { competition_id: competitionId } },
          body: {
            description: description.trim() || null,
          },
          credentials: "include",
        },
      );
      unwrapResponse({ data, error, response });
      toast.success("Beskrivelse og historikk er oppdatert.");
      setIsEditing(false);
      router.refresh();
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Kunne ikke lagre.";
      setErrorMessage(message);
      toast.error(message);
    } finally {
      setIsSaving(false);
    }
  }

  function handleCancel() {
    setDescription(initialDescription ?? "");
    setErrorMessage(null);
    setIsEditing(false);
  }

  return (
    <Card className="border-border/70 bg-card/70">
      <CardHeader className="flex flex-row items-start justify-between gap-4">
        <div>
          <CardTitle className="text-lg text-foreground">
            Om konkurransen og historikk (Markdown)
          </CardTitle>
          <CardDescription>
            Vises på den offentlige konkurransesiden (
            <code>/competitions/{competitionSlug}</code>). Støtter Markdown for
            turneringsinfo, praktisk informasjon og tidligere vinnere.
          </CardDescription>
        </div>
        {!isEditing ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setIsEditing(true)}
          >
            Rediger
          </Button>
        ) : null}
      </CardHeader>
      <CardContent className="space-y-4">
        {isEditing ? (
          <>
            <div className="space-y-2">
              <Label htmlFor="competition-description-markdown">
                Innhold (Markdown)
              </Label>
              <textarea
                id="competition-description-markdown"
                rows={12}
                maxLength={50000}
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder="Skriv informasjon om turneringen, arena, praktisk info og tidligere vinnere i Markdown..."
                disabled={isSaving}
                className="flex w-full rounded-md border border-input bg-transparent px-3 py-2 font-mono text-sm shadow-xs placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
              />
            </div>
            {errorMessage ? (
              <p className="text-sm text-destructive">{errorMessage}</p>
            ) : null}
            <div className="flex gap-2">
              <Button
                type="button"
                size="sm"
                onClick={() => void handleSave()}
                disabled={isSaving}
              >
                {isSaving ? "Lagrer..." : "Lagre"}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={handleCancel}
                disabled={isSaving}
              >
                Avbryt
              </Button>
            </div>
          </>
        ) : initialDescription && initialDescription.trim().length > 0 ? (
          <div className="prose prose-sm prose-slate max-w-none dark:prose-invert">
            <Markdown>{initialDescription}</Markdown>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground italic">
            Ingen beskrivelse eller historikk er lagt inn ennå.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
