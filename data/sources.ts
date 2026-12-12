// Backed by the canonical editable catalogue in `data/catalogue.json`.

import rawCatalogue from "./catalogue.json";
import { deriveCatalogue, type CatalogueDocument, type SourceReference } from "@/lib/catalogue";

export type { SourceReference };

const derived = deriveCatalogue(rawCatalogue as unknown as CatalogueDocument);

export const SOURCES: readonly SourceReference[] = derived.sources;
export const SOURCES_BY_CODE: ReadonlyMap<string, SourceReference> = derived.sourcesByCode;
