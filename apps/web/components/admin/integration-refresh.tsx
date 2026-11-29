"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
export function IntegrationRefresh({ active }: { active: boolean }) {
  const router = useRouter();
  useEffect(() => {
    const timer = window.setInterval(
      () => {
        if (document.visibilityState === "visible") router.refresh();
      },
      active ? 15000 : 60000,
    );
    return () => window.clearInterval(timer);
  }, [active, router]);
  return null;
}
