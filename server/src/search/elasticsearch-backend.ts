import { Client } from "@elastic/elasticsearch";
import type { SearchBackend, SearchDoc } from "./search-backend";

const INDEX = "leadradar-opportunities";

export class ElasticSearchBackend implements SearchBackend {
  private readonly client: Client;
  private ready: Promise<void> | null = null;

  constructor(url: string) {
    this.client = new Client({ node: url });
  }

  // Create the index with an explicit mapping on first use if it doesn't exist.
  private ensureIndex(): Promise<void> {
    if (!this.ready) {
      this.ready = (async () => {
        const exists = await this.client.indices.exists({ index: INDEX });
        if (!exists) {
          await this.client.indices.create({
            index: INDEX,
            mappings: {
              properties: {
                username: { type: "text" },
                messageExcerpt: { type: "text" },
                platform: { type: "text" },
                tags: { type: "text" },
                intentScore: { type: "integer" },
              },
            },
          });
        }
      })();
    }
    return this.ready;
  }

  async index(doc: SearchDoc): Promise<void> {
    await this.ensureIndex();
    await this.client.index({
      index: INDEX,
      id: doc.id,
      document: {
        username: doc.username,
        messageExcerpt: doc.messageExcerpt,
        platform: doc.platform,
        tags: doc.tags,
        intentScore: doc.intentScore,
      },
      refresh: true,
    });
  }

  async remove(id: string): Promise<void> {
    await this.ensureIndex();
    await this.client.delete({ index: INDEX, id, refresh: true }).catch(() => {});
  }

  async query(term: string): Promise<string[]> {
    await this.ensureIndex();
    const t = term.trim();
    const res = await this.client.search<{ intentScore: number }>({
      index: INDEX,
      size: 100,
      query: t
        ? {
            multi_match: {
              query: t,
              fields: ["username", "messageExcerpt", "platform", "tags"],
            },
          }
        : { match_all: {} },
      ...(t ? {} : { sort: [{ intentScore: "desc" }] }),
    });
    return res.hits.hits.map((h) => String(h._id));
  }
}
