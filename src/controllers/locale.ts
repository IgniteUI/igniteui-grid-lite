import { getCurrentI18n, getI18nManager } from 'igniteui-i18n-core';
import type { ReactiveController, ReactiveControllerHost } from 'lit';

/** Fires on `setCurrentI18n` and on a `<html lang>` change. */
const LOCALE_CHANGE = 'onResourceChange';

/** Whether `Intl` accepts `tag`, e.g. 'de-DE' yes, 'xx_yy' no. */
function isValidLocale(tag: string): boolean {
  try {
    Intl.getCanonicalLocales(tag);
    return true;
  } catch {
    return false;
  }
}

/** Resolves the host locale. A global change updates the host. See `locale.spec.md`. */
class LocaleController implements ReactiveController {
  readonly #host: ReactiveControllerHost;

  /** Valid only. */
  #ownLocale?: string;

  #onChange = (): void => {
    this.#host.requestUpdate();
  };

  constructor(host: ReactiveControllerHost) {
    this.#host = host;
    host.addController(this);
  }

  /** @internal */
  public hostConnected(): void {
    getI18nManager().addEventListener(LOCALE_CHANGE, this.#onChange);

    // A global change while detached fired no event here.
    this.#onChange();
  }

  /** @internal */
  public hostDisconnected(): void {
    getI18nManager().removeEventListener(LOCALE_CHANGE, this.#onChange);
  }

  /** The host's own locale. An invalid tag warns and falls back to the global one. */
  public set locale(tag: string | undefined) {
    this.#ownLocale = undefined;

    if (!tag) {
      return;
    }

    if (isValidLocale(tag)) {
      this.#ownLocale = tag;
      return;
    }

    // biome-ignore lint/suspicious/noConsole: the locale is user input that silently does nothing
    console.warn(`Invalid grid locale '${tag}'. Using the global locale '${getCurrentI18n()}'.`);
  }

  /** The own locale, else the global one. */
  public get locale(): string {
    return this.#ownLocale ?? getCurrentI18n();
  }
}

/** Returns the locale resolver of `host`. */
export function addLocale(host: ReactiveControllerHost): LocaleController {
  return new LocaleController(host);
}
