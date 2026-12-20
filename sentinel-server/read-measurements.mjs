import { readFile } from 'node:fs/promises';

const file = new URL('./data/measurements.jsonl', import.meta.url);

export async function readMeasurements(fromMs, toMs, experiment = false) {
  const source = experiment ? new URL('./datasets/ai-experiment.jsonl', import.meta.url) : file;
  let text;
  try {
    text = await readFile(source, 'utf8');
  } catch (error) {
    if (!experiment && error.code === 'ENOENT') return [];
    throw error;
  }

  // Her tamamlanan kayıt bir satır sonuyla biter.
  const completeLines = text.split('\n').slice(0, -1);
  const records = [];

  for (const line of completeLines) {
    if (!line.trim()) continue;

    let record;
    try {
      record = JSON.parse(line);
    } catch {
      continue;
    }

    if (typeof record?.time !== 'string') continue;

    const timeMs = Date.parse(record.time);
    if (timeMs >= fromMs && timeMs < toMs) {
      records.push(record);
    }
  }

  return records;
}
