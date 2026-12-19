// What is said when a part of the app does not arrive, instead of a blank page or an endless wait.
import { Component, type ReactNode } from "react";
import { ENGINE_DOWN, engine, useEngineDown } from "../bridge/index.ts";
import { Icon } from "./icons.tsx";

export function EngineNotice() {
  if (!useEngineDown()) return null;
  return (
    <div className="engine-notice" role="alert">
      <span>{ENGINE_DOWN}</span>
      <button type="button" className="button button-tinted button-small" onClick={() => engine.retry()}>
        <Icon name="restart" size={15} />Try again
      </button>
    </div>
  );
}

/** A screen fetched on demand may not come: the page is reloaded to ask for it again. */
export class ScreenBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError = () => ({ failed: true });
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="page" role="alert">
        <h1 className="large-title">This screen could not be loaded.</h1>
        <p className="lead">Check your connection, then reload.</p>
        <button type="button" className="button button-primary" onClick={() => location.reload()}>
          <Icon name="restart" size={18} />Reload
        </button>
      </div>
    );
  }
}
