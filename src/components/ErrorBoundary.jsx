import { Component } from 'react';
import { clearSaved } from '../state/storage.js';

/** Last resort: a way forward instead of a blank page. */
export default class ErrorBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main role="alert" className="mx-auto max-w-lg space-y-4 p-6 pt-16">
        <h1 className="text-xl font-bold">Something went wrong</h1>
        <p>Your work is saved in this browser. Reload the page to carry on. If this message comes back, start fresh, which deletes the saved request and edits.</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>Reload</button>
          <button type="button" className="btn btn-quiet" onClick={() => { clearSaved(); window.location.reload(); }}>Start fresh</button>
        </div>
      </main>
    );
  }
}
