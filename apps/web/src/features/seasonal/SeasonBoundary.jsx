import { Component } from "react";
import * as report from "../app-errors/report.js";

// Граница вокруг всего зимнего слоя: украшение не вправе погасить окно. При любой ошибке слой не рисуется (приложение
// работает без украшений), ошибка уходит в журнал окна. Ленивый кусок слоя, не загрузившийся, ловится так же.
export default class SeasonBoundary extends Component {
  static getDerivedStateFromError() {
    return { failed: true };
  }

  state = { failed: false };

  componentDidCatch(caught, info) {
    const failure =
      caught instanceof Error ? caught : new Error(String(caught));
    const chain = String(info?.componentStack || "").trim();
    if (chain !== "" && !String(failure.stack).includes(chain)) {
      failure.stack = `${failure.stack}\n${chain}`;
    }
    try {
      report.captureRendererError(failure, { kind: failure.name || "Error" });
    } catch {
      // журнал недоступен — окну всё равно жить
    }
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}
