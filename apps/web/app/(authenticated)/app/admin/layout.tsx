import type { ReactNode } from "react";
import { AdminNavigation } from "@/components/admin/admin-navigation";
import { integrationContext } from "@/features/integrations/data";
import styles from "@/components/admin/admin.module.css";

export default async function AdminLayout({ children }: { children: ReactNode }) {
  await integrationContext();
  return (
    <div className={styles.layout}>
      <AdminNavigation />
      <div className={styles.content}>{children}</div>
    </div>
  );
}
