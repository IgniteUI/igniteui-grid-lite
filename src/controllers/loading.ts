import type { ReactiveControllerHost } from 'lit';
import type { PipelineActivity } from './pipeline.js';

/** `pending`: a remote hook runs, within the delay. */
export type LoadState = 'idle' | 'pending' | 'loading';

/** Hook run time before the overlay covers rows. Quicker runs don't flash it. Exported for tests. */
export const REMOTE_LOADING_DELAY = 300;

/** The host's own `loading`, or a remote hook run. See `loading.spec.md`. */
class LoadingController {
  readonly #host: ReactiveControllerHost;
  #timer?: ReturnType<typeof setTimeout>;
  #own = false;
  #remote: LoadState = 'idle';

  constructor(host: ReactiveControllerHost) {
    this.#host = host;
  }

  /** The host's own `loading`: shown at once. */
  public set loading(value: boolean) {
    this.#own = value;
  }

  /** `loading` when the host's own `loading` is set, else the remote state. */
  public get state(): LoadState {
    return this.#own ? 'loading' : this.#remote;
  }

  /** The pipeline's activity. `busy` is `pending`, then `loading` after the delay. */
  public set activity(activity: PipelineActivity) {
    clearTimeout(this.#timer);

    if (activity === 'idle') {
      this.#setRemote('idle');
      return;
    }

    this.#setRemote('pending');
    this.#timer = setTimeout(() => this.#setRemote('loading'), REMOTE_LOADING_DELAY);
  }

  /** The pipeline reports changes only: each call is one. */
  #setRemote(remote: LoadState): void {
    this.#remote = remote;
    this.#host.requestUpdate();
  }
}

/** Returns the loading state of `host`. */
export function addLoading(host: ReactiveControllerHost): LoadingController {
  return new LoadingController(host);
}
