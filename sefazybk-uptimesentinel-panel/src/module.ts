import { PanelPlugin } from '@grafana/data';
import { SimpleOptions } from './types';
import { SimplePanel } from './components/SimplePanel';

export const plugin = new PanelPlugin<SimpleOptions>(SimplePanel).setPanelOptions((builder) => {
  return builder
    .addNumberInput({
      path: 'thresholdMs',
      name: 'Slow threshold (ms)',
      description: 'Requests exceeding this threshold are slow. Failed requests also trigger the alert rules.',
      defaultValue: 1000,
      settings: { min: 1, integer: true },
      category: ['Alert rules'],
    })
    .addSliderInput({
      path: 'consecutiveCount',
      name: 'Rule B: consecutive slow or failed requests',
      description: 'Number of consecutive slow or failed requests required to raise an alarm.',
      defaultValue: 3,
      settings: { min: 2, max: 10, step: 1 },
      category: ['Alert rules'],
    })
    .addBooleanSwitch({
      path: 'showIncidents',
      name: 'Show injected incidents',
      description: 'Shade the time ranges where a failure was injected (needs ground-truth labels).',
      defaultValue: true,
      category: ['Display'],
    });
});
