import { PanelPlugin } from '@grafana/data';
import { SimpleOptions } from './types';
import { SimplePanel } from './components/SimplePanel';

export const plugin = new PanelPlugin<SimpleOptions>(SimplePanel).setPanelOptions((builder) => {
  return builder
    // ---- Uptime Sentinel ayarları ----
    .addNumberInput({
      path: 'thresholdMs',
      name: 'Slow threshold (ms)',
      description: 'A measurement slower than this counts as slow.',
      defaultValue: 1000,
      settings: { min: 1, integer: true },
      category: ['Alert rules'],
    })
    .addSliderInput({
      path: 'consecutiveCount',
      name: 'Rule B: consecutive slow measurements',
      description: 'Rule B raises an alarm only after this many slow measurements in a row.',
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
    // ---- Şablonun eski ayarları (7.3'te temizlenecek) ----
    .addTextInput({
      path: 'text',
      name: 'Simple text option',
      description: 'Description of panel option',
      defaultValue: 'Default value of text input option',
    })
    .addBooleanSwitch({
      path: 'showSeriesCount',
      name: 'Show series counter',
      defaultValue: false,
    })
    .addRadio({
      path: 'seriesCountSize',
      defaultValue: 'sm',
      name: 'Series counter size',
      settings: {
        options: [
          { value: 'sm', label: 'Small' },
          { value: 'md', label: 'Medium' },
          { value: 'lg', label: 'Large' },
        ],
      },
      showIf: (config) => config.showSeriesCount,
    });
});