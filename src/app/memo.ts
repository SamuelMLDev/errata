import { Component, type ComponentType, h } from 'preact'
/** Skips re-rendering unless a prop changes. */
export function memo<P extends object>(C: (p: P) => preact.JSX.Element | null): ComponentType<P> {
  return class extends Component<P> {
    shouldComponentUpdate(next: P) { const a = this.props as Record<string, unknown>, b = next as Record<string, unknown>; return Object.keys(b).some(k => k !== 'children' && a[k] !== b[k]) }
    render() { return h(C as never, this.props as never) }
  } as unknown as ComponentType<P>
}
