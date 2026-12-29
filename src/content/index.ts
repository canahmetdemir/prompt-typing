import type { Catalog } from '../contracts/content.ts';

// `import()` yerine glob: katalog henüz üretilmemişken tür denetimi ve testler kırılmasın.
const generated = import.meta.glob<Catalog>('./generated/catalog.json', { import: 'default' });

export async function loadCatalog(): Promise<Catalog> {
  const load = generated['./generated/catalog.json'];
  if (!load) throw new Error('The task catalogue has not been generated; run "npm run content".');
  return load();
}
