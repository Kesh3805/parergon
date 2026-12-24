import { InjectionToken, type Signal } from "@angular/core";
import type { Artifact, ArtifactRecord, Dock, LiveArtifact } from "@parergon/core/runs";

/** The workspace around a place: what is pinned, what is on the page and what is open. */
export interface PrgWorkspace {
  readonly dock: Signal<Dock>;
  readonly live: Signal<ReadonlyMap<string, LiveArtifact>>;
  readonly open: Signal<string | undefined>;
  readonly promoteLabel: Signal<string>;
  /** What promoting does. Without it there is no button for it. */
  readonly onPromote: Signal<((record: ArtifactRecord) => void) | undefined>;
  /** Says that an artifact is on the page, until the function it returns is called. */
  see(runId: string, artifact: Artifact, history: boolean): () => void;
  pin(runId: string, artifact: Artifact): void;
  unpin(key: string): void;
  show(key: string, from?: HTMLElement): void;
  close(): void;
}

/** Injected by a component of yours inside `<parergon-workspace>`. Outside one it is not there, and an artifact is only drawn. */
export const PRG_WORKSPACE = new InjectionToken<PrgWorkspace>("PrgWorkspace");
