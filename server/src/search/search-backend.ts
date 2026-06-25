// A search doc is the subset of an opportunity that is searchable / rankable.
export interface SearchDoc {
  id: string;
  username: string;
  messageExcerpt: string;
  platform: string;
  tags: string;
  intentScore: number;
}

// Returns matching opportunity ids in rank order. Backed by Postgres ILIKE by
// default; Elasticsearch when ELASTICSEARCH_URL is configured.
export interface SearchBackend {
  index(doc: SearchDoc): Promise<void>;
  remove(id: string): Promise<void>;
  query(term: string): Promise<string[]>;
}
