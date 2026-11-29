import { permanentRedirect } from "next/navigation";
export default function CatalogAdministrationRedirect() {
  permanentRedirect("/app/admin/integrations");
}
