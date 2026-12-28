import { Component, type ReactNode } from 'react'

const STALE = /dynamically imported module|importing a module script|module script failed|error loading/i
/** The app loads some parts only when they are needed. After an update, a page left open asks for files that are gone. */
export const isStale = (e: unknown) => STALE.test(e instanceof Error ? e.message : String(e))

/** Shows what to do when something inside fails. Without it, React takes the whole app off the screen and leaves it black. */
export class Catch extends Component<{ children: ReactNode; page?: boolean }, { failed: unknown }> {
  state = { failed: null }
  static getDerivedStateFromError(e: unknown) { return { failed: e ?? 'unknown' } }
  render() {
    if (!this.state.failed) return this.props.children
    const text = isStale(this.state.failed) ? 'This part did not load. The app has probably been updated since you opened it. Reload to get the new version.' : 'Reload the app to carry on. Everything already saved is still there.'
    const reload = <button className="main wide" onClick={() => location.reload()}>Reload</button>
    return this.props.page ? <div className="door" role="alert"><h1>Something went wrong</h1><p>{text}</p>{reload}</div> : <div role="alert"><p>{text}</p>{reload}</div>
  }
}
