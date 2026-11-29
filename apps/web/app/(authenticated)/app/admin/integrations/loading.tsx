import { Skeleton } from "@talence/ui";
export default function IntegrationLoading() {
  return (
    <div aria-label="Loading integrations">
      <Skeleton />
      <Skeleton />
      <Skeleton />
    </div>
  );
}
