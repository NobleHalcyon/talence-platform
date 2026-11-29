"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import { Button, StatusBadge } from "@talence/ui";

import { appendCatalogBatch, catalogBrowseCache } from "@/features/catalog/browse-cache";
import { parseCatalogSearchResult } from "@/features/catalog/parse";
import { catalogHref, catalogQueryToSearchParams } from "@/features/catalog/query";
import type {
  CatalogDeckOption,
  CatalogSearchQuery,
  CatalogSearchResult,
} from "@/features/catalog/types";
import { CatalogBrowseMemory } from "./catalog-browse-memory";
import { CatalogResultItems } from "./catalog-result-items";
import styles from "./catalog.module.css";

const subscribe = () => () => {};
const clientReady = () => true;
const serverReady = () => false;
type LoadProblem = { message: string; reload?: boolean };

export function CatalogInfiniteResults({
  query,
  initialResult,
  cacheKey,
  deckOptions,
  attemptSeed,
  occurredAt,
  toolbar,
}: {
  query: CatalogSearchQuery;
  initialResult: CatalogSearchResult;
  cacheKey: string | null;
  deckOptions: CatalogDeckOption[];
  attemptSeed: string;
  occurredAt: string;
  toolbar: ReactNode;
}) {
  const router = useRouter();
  // The server batch hydrates first; browser-only saved rows can then extend it.
  const ready = useSyncExternalStore(subscribe, clientReady, serverReady);
  const restored = useSyncExternalStore(
    subscribe,
    () =>
      cacheKey ? (catalogBrowseCache.get(cacheKey, initialResult) ?? initialResult) : initialResult,
    () => initialResult,
  );
  const [appended, setAppended] = useState<CatalogSearchResult | null>(null);
  // Cache expiry must never remove cards from the currently mounted list.
  if (ready && appended === null) setAppended(restored);
  const result = appended ?? restored;
  const [loading, setLoading] = useState(false);
  const [problem, setProblem] = useState<LoadProblem | null>(null);
  const pending = useRef<AbortController | null>(null);
  const completedCursors = useRef(new Set<string>());
  const sentinel = useRef<HTMLDivElement>(null);

  useEffect(
    () => () => {
      pending.current?.abort();
      pending.current = null;
    },
    [],
  );
  useEffect(() => {
    if (ready && cacheKey) catalogBrowseCache.set(cacheKey, initialResult, result);
  }, [ready, cacheKey, initialResult, result]);

  const loadMore = useCallback(async () => {
    const cursor = result.nextCursor;
    if (!ready || !cursor || pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    setLoading(true);
    setProblem(null);
    try {
      const parameters = catalogQueryToSearchParams(query, { cursor });
      const response = await fetch(`/api/catalog/search?${parameters}`, {
        signal: controller.signal,
        cache: "no-store",
        credentials: "same-origin",
      });
      const body = await response.json();
      if (controller.signal.aborted) return;
      if (!response.ok || body?.ok !== true) {
        setProblem({
          message:
            body?.reason === "rate_limited"
              ? "Too many requests. Try again shortly."
              : "Couldn't load more cards.",
        });
        return;
      }
      const next = parseCatalogSearchResult(body.data);
      if (!next || next.items.length > query.pageSize) {
        setProblem({ message: "Couldn't load more cards." });
        return;
      }
      if (
        next.catalog.version !== initialResult.catalog.version ||
        next.currency !== initialResult.currency ||
        next.totalCount !== initialResult.totalCount ||
        (next.nextCursor !== null &&
          (next.nextCursor === cursor || completedCursors.current.has(next.nextCursor)))
      ) {
        setProblem({ message: "Catalog changed. Reload results.", reload: true });
        return;
      }
      completedCursors.current.add(cursor);
      setAppended((current) =>
        appendCatalogBatch(current ?? result, next, query.returnAllVariants),
      );
    } catch {
      if (!controller.signal.aborted) setProblem({ message: "Couldn't load more cards." });
    } finally {
      if (pending.current === controller && !controller.signal.aborted) {
        pending.current = null;
        setLoading(false);
      }
    }
  }, [
    ready,
    result,
    query,
    initialResult.catalog.version,
    initialResult.currency,
    initialResult.totalCount,
  ]);

  useEffect(() => {
    if (
      !ready ||
      !result.nextCursor ||
      loading ||
      problem ||
      !sentinel.current ||
      typeof IntersectionObserver === "undefined"
    )
      return;
    const main = document.getElementById("main-content");
    const root = main && /auto|scroll/.test(getComputedStyle(main).overflowY) ? main : null;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) void loadMore();
      },
      { root, rootMargin: "0px 0px 600px 0px" },
    );
    observer.observe(sentinel.current);
    return () => observer.disconnect();
  }, [ready, result.nextCursor, loading, problem, loadMore]);

  const count = result.totalCount ?? result.items.length;
  return (
    <section
      id="catalog-results"
      className={styles.results}
      aria-labelledby="catalog-results-title"
    >
      <CatalogBrowseMemory cacheKey={cacheKey ?? catalogHref(query)} ready={ready} />
      <div className={styles.resultHeader}>
        <h2 id="catalog-results-title">
          {count.toLocaleString("en-US")} {count === 1 ? "result" : "results"}
        </h2>
        {toolbar}
      </div>
      <CatalogResultItems
        items={result.items}
        from={catalogHref(query)}
        decks={deckOptions}
        view={query.view}
        attemptSeed={attemptSeed}
        occurredAt={occurredAt}
      />
      <span className={styles.visuallyHidden} role="status" aria-live="polite" aria-atomic="true">
        {result.items.length} cards loaded{loading ? ", loading more" : ""}.
      </span>
      {result.nextCursor || problem ? (
        <div ref={sentinel} className={styles.loadMore} aria-busy={loading}>
          {problem ? <p role="alert">{problem.message}</p> : null}
          <Button
            variant="secondary"
            disabled={loading || !ready}
            aria-controls="catalog-results"
            onClick={() => {
              if (problem?.reload) {
                if (cacheKey) catalogBrowseCache.delete(cacheKey);
                router.refresh();
              } else void loadMore();
            }}
          >
            {loading
              ? "Loading…"
              : problem?.reload
                ? "Reload results"
                : problem
                  ? "Retry"
                  : "Load more"}
          </Button>
        </div>
      ) : null}
      {result.items.some((item) => item.digital) ? (
        <StatusBadge tone="information">Digital results included by filter</StatusBadge>
      ) : null}
    </section>
  );
}
