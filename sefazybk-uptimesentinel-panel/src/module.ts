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
    })
    .addBooleanSwitch({
      path: 'showAi',
      name: 'Compare with logistic regression',
      description: 'Train on earlier labelled measurements and compare alarms on later measurements.',
      defaultValue: false,
      category: ['AI experiment'],
    })
    .addSliderInput({
      path: 'trainingPercent',
      name: 'Training share (%)',
      description: 'The test period starts at the next normal sample at or after this split.',
      defaultValue: 60,
      settings: { min: 40, max: 80, step: 5 },
      category: ['AI experiment'],
      showIf: (options) => Boolean(options.showAi),
    })
    .addBooleanSwitch({
      path: 'autoThreshold',
      name: 'Auto threshold (validation)',
      description:
        'Tune on the last quarter of the training period, then refit before testing. Turn off to choose a manual threshold.',
      defaultValue: true,
      category: ['AI experiment'],
      showIf: (options) => Boolean(options.showAi),
    })
    .addSliderInput({
      path: 'aiThreshold',
      name: 'AI alarm threshold',
      defaultValue: 0.5,
      settings: { min: 0.3, max: 0.9, step: 0.05 },
      category: ['AI experiment'],
      showIf: (options) => Boolean(options.showAi) && options.autoThreshold === false,
    });
});
