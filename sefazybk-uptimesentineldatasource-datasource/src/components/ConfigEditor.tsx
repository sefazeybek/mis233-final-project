import React, { ChangeEvent } from 'react';
import { InlineField, Input } from '@grafana/ui';
import { DataSourcePluginOptionsEditorProps } from '@grafana/data';
import { MyDataSourceOptions } from '../types';

type Props = DataSourcePluginOptionsEditorProps<MyDataSourceOptions>;

export function ConfigEditor(props: Props) {
  const { onOptionsChange, options } = props;

  // Adres Grafana'nın kendi "url" alanına yazılıyor.
  // access: 'proxy' → istekler tarayıcıdan değil, Grafana sunucusu üzerinden gidiyor.
  const onUrlChange = (event: ChangeEvent<HTMLInputElement>) => {
    onOptionsChange({ ...options, url: event.target.value, access: 'proxy' });
  };

  return (
    <>
      <InlineField
        label="API URL"
        labelWidth={14}
        interactive
        tooltip="Address of the Uptime Sentinel measurement API, e.g. http://host.docker.internal:3200"
      >
        <Input
          id="config-editor-api-url"
          onChange={onUrlChange}
          value={options.url || ''}
          placeholder="http://host.docker.internal:3200"
          width={40}
        />
      </InlineField>

      <p style={{ marginTop: 16, opacity: 0.7 }}>Developed by Sefa İsmail Zeybek · MIS 233, Fall 2026</p>
    </>
  );
}
