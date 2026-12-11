type SeriesSize = 'sm' | 'md' | 'lg';

export interface SimpleOptions {
  text: string;
  showSeriesCount: boolean;
  seriesCountSize: SeriesSize;
  thresholdMs: number;
  consecutiveCount: number;
  showIncidents: boolean;
}