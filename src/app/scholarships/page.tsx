"use client";
import React from "react";
import { Loader2 } from "lucide-react";
import { ScholarshipsApp } from "./components/scholarships-app";
import { useTrpcScholarshipsStore } from "./components/store";

function Live() {
  const store = useTrpcScholarshipsStore();
  return <ScholarshipsApp store={store} />;
}

/** Client-only, like Tasks and Jobs: deadlines count down in the viewer's time. */
export default function ScholarshipsPage() {
  const [mounted, setMounted] = React.useState(false);
  React.useEffect(() => setMounted(true), []);
  if (!mounted) return <Loader2 className="mx-auto mt-24 size-5 animate-spin text-muted-foreground" />;
  return <Live />;
}
