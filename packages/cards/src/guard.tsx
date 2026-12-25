import { Component, type ReactNode } from "react";

export class Guard extends Component<{ readonly failed: (error: unknown) => void; readonly children: ReactNode }, { readonly broken: boolean }> {
  override state = { broken: false };
  static getDerivedStateFromError = () => ({ broken: true });
  override componentDidCatch(error: unknown): void {
    this.props.failed(error);
  }
  override render(): ReactNode {
    return this.state.broken ? null : this.props.children;
  }
}
