"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Button, Drawer } from "@talence/ui";

import styles from "./admin.module.css";

const groups = [
  { label: "Users", links: [{ label: "Invitations", href: "/app/admin/invites" }] },
  {
    label: "Integrations",
    links: [
      { label: "Status", href: "/app/admin/integrations" },
      { label: "Scheduler", href: "/app/admin/integrations/scheduler" },
      { label: "Logs", href: "/app/admin/integrations/logs" },
    ],
  },
];

export function AdminNavigation() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  function links() {
    return (
      <nav aria-label="Administration" className={styles.navigation}>
        {groups.map((group) => (
          <div className={styles.group} key={group.label}>
            <span className={styles.groupLabel}>{group.label}</span>
            <ul>
              {group.links.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    aria-current={pathname === link.href ? "page" : undefined}
                    onClick={() => setOpen(false)}
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
        <Link
          className={styles.operations}
          href="/app/admin/operations"
          aria-current={pathname === "/app/admin/operations" ? "page" : undefined}
          onClick={() => setOpen(false)}
        >
          Operations
        </Link>
      </nav>
    );
  }
  return (
    <>
      <aside className={styles.contextPane}>{links()}</aside>
      <div className={styles.mobileNavigation}>
        <Button variant="secondary" onClick={() => setOpen(true)}>
          Admin menu
        </Button>
        <Drawer open={open} onOpenChange={setOpen} side="start" title="Administration">
          {links()}
        </Drawer>
      </div>
    </>
  );
}
