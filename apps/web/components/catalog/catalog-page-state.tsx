import { ButtonLink, EmptyState, ErrorState, InlineAlert } from "@talence/ui";

import { catalogHref, defaultCatalogQuery } from "@/features/catalog/query";
import type {
  CatalogLoadFailureReason,
  CatalogLoadResult,
  CatalogDeckOption,
  CatalogQueryParseResult,
  CatalogSearchResult,
} from "@/features/catalog/types";

import { CatalogControls } from "./catalog-controls";
import { CatalogResults } from "./catalog-results";
import styles from "./catalog.module.css";

function catalogFailureMessage(reason: CatalogLoadFailureReason, requestId: string): string {
  const nextStep = (() => {
    switch (reason) {
      case "timeout":
        return "The catalog query exceeded the current processing limit. Nothing changed. Retry it, or remove a broad filter to reduce the work.";
      case "rate_limited":
        return "The catalog search allowance is temporarily exhausted. Nothing changed. Wait briefly, then retry.";
      case "configuration_required":
        return "The catalog service is not configured for this environment. Nothing changed.";
      case "invalid_response":
        return "The catalog returned an invalid response. Nothing changed. Retry the request.";
      case "service_unavailable":
        return "The catalog service could not be reached. Nothing changed. Retry after the service is available.";
      default:
        return "The catalog request failed. Nothing changed. Retry the request.";
    }
  })();
  return `${nextStep} Request ID: ${requestId}`;
}

function catalogFailureTitle(reason: CatalogLoadFailureReason): string {
  switch (reason) {
    case "timeout":
      return "Catalog query timed out";
    case "rate_limited":
      return "Catalog search is temporarily limited";
    case "configuration_required":
      return "Catalog is not configured";
    case "invalid_response":
      return "Catalog response was invalid";
    default:
      return "Catalog results are unavailable";
  }
}

export function CatalogPageState({
  parsed,
  result,
  deckOptions = [],
  browseScope,
}: {
  parsed: CatalogQueryParseResult;
  result: CatalogLoadResult<CatalogSearchResult>;
  deckOptions?: CatalogDeckOption[];
  browseScope?: string;
}) {
  return (
    <div className={styles.catalogPage}>
      <CatalogControls
        query={parsed.query}
        resultCount={result.ok ? result.data.totalCount : null}
      />
      {parsed.notices.map((notice) => (
        <InlineAlert title="Search adjusted" tone="warning" key={notice}>
          {notice}
        </InlineAlert>
      ))}
      {!result.ok ? (
        <ErrorState
          title={catalogFailureTitle(result.reason)}
          message={catalogFailureMessage(result.reason, result.requestId)}
          action={
            <ButtonLink href={catalogHref(parsed.query)} variant="secondary">
              Retry catalog
            </ButtonLink>
          }
        />
      ) : result.data.items.length === 0 ? (
        <EmptyState
          title="No printings match"
          message="Try removing a filter or broadening the language, digital, or nondefault-object choices."
          action={
            <ButtonLink
              href={catalogHref({
                ...defaultCatalogQuery(parsed.query.view),
                pageSize: parsed.query.pageSize,
              })}
              variant="secondary"
            >
              Clear search
            </ButtonLink>
          }
        />
      ) : (
        <CatalogResults
          query={parsed.query}
          result={result.data}
          preview={result.preview}
          deckOptions={deckOptions}
          browseScope={browseScope}
        />
      )}
    </div>
  );
}
