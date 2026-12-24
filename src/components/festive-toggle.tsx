"use client";

import * as React from "react";
import { Snowflake } from "lucide-react";

import { Button } from "@/components/ui/button";
import { isChristmasSeason } from "@/lib/season";
import { setFestive, useFestive } from "@/lib/use-festive";
import { cn } from "@/lib/utils";

// Kept apart from festive.tsx: a client file used by both the root layout and the homepage goes
// missing from the homepage's bundle, and the build fails.

function useSeason() {
  const [season, setSeason] = React.useState(false);
  React.useEffect(() => setSeason(isChristmasSeason(new Date())), []);
  return season;
}

/** Turns the Christmas look on and off. Shows only in season. */
export function FestiveToggle({ withLabel, className }: { withLabel?: boolean; className?: string }) {
  const on = useFestive();
  if (!useSeason()) return null;
  const label = on ? "Turn off Christmas look" : "Turn on Christmas look";
  if (withLabel)
    return (
      <button type="button" onClick={() => setFestive(!on)} className={cn("inline-flex h-11 items-center gap-2", className)}>
        <Snowflake className="size-4" aria-hidden />
        {label}
      </button>
    );
  return (
    <Button
      variant="ghost"
      size="icon"
      className={cn("size-8 text-muted-foreground hover:text-foreground", on && "text-brand", className)}
      onClick={() => setFestive(!on)}
      aria-label={label}
      title={label}
    >
      <Snowflake className="size-4" />
    </Button>
  );
}
