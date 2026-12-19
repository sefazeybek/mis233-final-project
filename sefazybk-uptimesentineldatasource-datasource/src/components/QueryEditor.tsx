import React, { ChangeEvent } from 'react';
import { InlineField, InlineSwitch, Input, Stack } from '@grafana/ui';
import { QueryEditorProps } from '@grafana/data';
import { DataSource } from '../datasource';
import { DEFAULT_QUERY, MyDataSourceOptions, MyQuery } from '../types';

type Props = QueryEditorProps<DataSource, MyQuery, MyDataSourceOptions>;

export function QueryEditor({ query, onChange, onRunQuery }: Props) {
  // Hedef adı yazıldıkça kaydet, kutudan çıkınca sorguyu çalıştır
  const onTargetChange = (event: ChangeEvent<HTMLInputElement>) => {
    onChange({ ...query, target: event.target.value });
  };

  // Etiket anahtarı değişince sorguyu hemen çalıştır
  const onLabelsChange = (event: ChangeEvent<HTMLInputElement>) => {
    onChange({ ...query, includeLabels: event.currentTarget.checked });
    onRunQuery();
  };

  return (
    <Stack gap={0}>
      <InlineField label="Target" labelWidth={12} tooltip="Which monitored target to show, e.g. demo-api">
        <Input
          id="query-editor-target"
          value={query.target ?? DEFAULT_QUERY.target ?? ''}
          onChange={onTargetChange}
          onBlur={onRunQuery}
          placeholder="demo-api"
          width={24}
        />
      </InlineField>
      <InlineField
        label="Ground-truth labels"
        labelWidth={22}
        tooltip="Adds the 'chaos' column that marks which measurements were affected by an injected failure"
      >
        <InlineSwitch id="query-editor-include-labels" value={query.includeLabels ?? true} onChange={onLabelsChange} />
      </InlineField>
      <InlineField
        label="Live"
        labelWidth={8}
        tooltip="Stream new measurements over WebSocket when the time range ends at now"
      >
        <InlineSwitch
          id="query-editor-live"
          value={query.live ?? false}
          onChange={(event: ChangeEvent<HTMLInputElement>) => {
            onChange({ ...query, live: event.currentTarget.checked });
            onRunQuery();
          }}
        />
      </InlineField>
    </Stack>
  );
}
