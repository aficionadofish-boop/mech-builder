// Loads the JSON data once and builds lookups (the engine's indexData). Demo states come along for the mockup.
import { loadData as loadEngineData } from './engine/data.js';

export function loadData() {
  return loadEngineData('data/', { demos: true });
}
