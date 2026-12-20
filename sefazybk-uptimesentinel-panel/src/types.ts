/**
 * Uptime Sentinel panelinin ayarları (Grafana'da sağdaki ayar menüsünde görünür).
 */
export interface SimpleOptions {
  /** Bu süreden yavaş ölçümler "yavaş" sayılır (ms). */
  thresholdMs: number;
  /** Kural B: art arda kaç yavaş ölçümde alarm verilsin. */
  consecutiveCount: number;
  /** Arıza başlatılan zaman aralıkları grafikte gölgelensin mi. */
  showIncidents: boolean;
  showAi?: boolean;
  trainingPercent?: number;
  aiThreshold?: number;
  autoThreshold?: boolean;
}
