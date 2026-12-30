"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  type EntryPayment,
  editionEntriesQueryKey,
  markEntryPayment,
} from "@/lib/api/entries-client";
import { Button } from "@/ui/components/button";

export function EntryPaymentButton({
  editionId,
  entryId,
  teamName,
  payment,
}: {
  editionId: string;
  entryId: string;
  teamName: string;
  payment: EntryPayment;
}) {
  const queryClient = useQueryClient();
  const paymentMutation = useMutation({
    mutationFn: (isPaid: boolean) => markEntryPayment(entryId, isPaid),
    onSuccess: (saved) => {
      toast.success(
        saved.is_paid
          ? `${teamName} er markert som betalt.`
          : `${teamName} er markert som ikke betalt.`,
      );
      return queryClient.invalidateQueries({
        queryKey: editionEntriesQueryKey(editionId),
      });
    },
    onError: () => {
      toast.error("Kunne ikke lagre betalingen. Prøv igjen.");
    },
  });

  const label = payment.is_paid
    ? "Marker som ikke betalt"
    : "Marker som betalt";

  return (
    <Button
      type="button"
      size="sm"
      variant="outline"
      aria-label={`${label}: ${teamName}`}
      disabled={paymentMutation.isPending}
      onClick={() => paymentMutation.mutate(!payment.is_paid)}
    >
      {label}
    </Button>
  );
}

export function describePaymentMark(payment: EntryPayment): string | null {
  if (!payment.marked_at) {
    return null;
  }
  const time = new Date(payment.marked_at).toLocaleString("nb-NO", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "Europe/Oslo",
  });
  const label = payment.is_paid
    ? "Markert som betalt"
    : "Markert som ikke betalt";
  return payment.marked_by_name
    ? `${label} ${time} av ${payment.marked_by_name}`
    : `${label} ${time}`;
}
