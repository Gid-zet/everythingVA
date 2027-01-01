"use client";
import { useSingleAccount } from "@/app/mail/use-single-account";
import { Button } from "@/components/ui/button";
import { api } from "@/trpc/react";
import { useLocalStorage } from "usehooks-ts";
import { toast } from "@/components/liquid-glass/glass-toast";
import { RefreshCw, Upload } from "lucide-react";

export default function PushCategoriesButton() {
  const { accountId } = useSingleAccount();
  const utils = api.useUtils();

  const pushCategoriesMutation = api.mail.pushCategoriesToEmailProvider.useMutation({
    onSuccess: (data) => {
      const emails = (n: number) => `${n} email${n !== 1 ? "s" : ""}`;
      if (data.needsReauth) {
        toast.error("Reconnect this email account in Accounts, then push your labels again.", { duration: 8000 });
      } else if (!data.success) {
        toast.warning(
          `${emails(data.successCount)} labelled, ${data.errorCount} failed.${data.errors[0] ? ` ${data.errors[0]}` : ""}`,
          { duration: 10000 },
        );
      } else if (data.successCount === 0) {
        toast.info("No labelled emails to push yet. Run the organizer first.");
      } else {
        toast.success(
          `${data.labels} label${data.labels !== 1 ? "s" : ""} added to ${emails(data.successCount)} in your mailbox.`,
        );
      }
      void utils.mail.getThreads.invalidate();
      void utils.mail.getThreadCounts.invalidate();
    },
    onError: (error) => {
      toast.error(`Failed to push categories: ${error.message}`);
    },
  });

  const handlePushCategories = async () => {
    if (!accountId) {
      toast.error("No account selected");
      return;
    }

    pushCategoriesMutation.mutate({ accountId });
  };

  return (
    <Button
      size="sm"
      variant="outline"
      onClick={handlePushCategories}
      disabled={!accountId || pushCategoriesMutation.isPending}
      className="flex items-center gap-2"
    >
      {pushCategoriesMutation.isPending ? (
        <RefreshCw className="h-4 w-4 animate-spin" />
      ) : (
        <Upload className="h-4 w-4" />
      )}
      {pushCategoriesMutation.isPending
        ? "Pushing..."
        : "Push Categories to Email Provider"}
    </Button>
  );
}
