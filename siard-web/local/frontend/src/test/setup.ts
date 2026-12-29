import "@siard-web/shared/test/setup";
import { cleanup } from "@testing-library/react";
import { afterEach, beforeEach, vi } from "vitest";

/**
 * jsdom has no EventSource; the app shell opens one for presence and the preview page one for
 * its preview. Tests find a stream in `instances` and drive it with `emit` and `refuse`.
 */
export class FakeEventSource {
  static readonly CONNECTING = 0;
  static readonly OPEN = 1;
  static readonly CLOSED = 2;
  static instances: FakeEventSource[] = [];

  onmessage: ((message: MessageEvent<string>) => void) | null = null;
  onerror: (() => void) | null = null;
  readyState = FakeEventSource.CONNECTING;
  readonly url: string;
  private readonly listeners = new Map<
    string,
    ((message: MessageEvent<string>) => void)[]
  >();

  constructor(url: string) {
    this.url = url;
    FakeEventSource.instances.push(this);
  }

  addEventListener(
    name: string,
    listener: (message: MessageEvent<string>) => void,
  ) {
    this.listeners.set(name, [...(this.listeners.get(name) ?? []), listener]);
  }

  close() {
    this.readyState = FakeEventSource.CLOSED;
  }

  /** Delivers a named event with JSON data, as the agent sends it. */
  emit(name: string, data: unknown) {
    this.readyState = FakeEventSource.OPEN;
    const message = new MessageEvent<string>(name, {
      data: JSON.stringify(data),
    });
    this.listeners.get(name)?.forEach((listener) => listener(message));
  }

  /** Delivers an event without a name, as `/api/events` sends them. */
  message(data: unknown) {
    this.readyState = FakeEventSource.OPEN;
    this.onmessage?.(
      new MessageEvent<string>("message", { data: JSON.stringify(data) }),
    );
  }

  /** The agent answered with an error status: the browser closes the stream and reports it. */
  refuse() {
    this.readyState = FakeEventSource.CLOSED;
    this.onerror?.();
  }

  /** The newest stream whose URL contains `part`. */
  static find(part: string): FakeEventSource | undefined {
    return FakeEventSource.instances
      .filter((source) => source.url.includes(part))
      .pop();
  }
}

beforeEach(() => {
  FakeEventSource.instances = [];
  vi.stubGlobal("EventSource", FakeEventSource);
});

// leaving the archive page closes its archive after a timeout (edit-metadata-page-navigation design D4): unmount
// here and let that request go out, so it does not reach the next test's fetch stub
afterEach(async () => {
  cleanup();
  await new Promise((resolve) => setTimeout(resolve));
});
