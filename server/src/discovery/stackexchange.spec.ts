import { parseQuestions, toOpportunity, type SeQuestion } from "./stackexchange";

const sample: SeQuestion = {
  question_id: 12345,
  title: "Looking for an alternative to Salesforce for a small team",
  body: "We are frustrated with the pricing. Any recommendation for a cheaper CRM?",
  link: "https://stackoverflow.com/questions/12345",
  owner_name: "jane_dev",
  creation_date: 1_700_000_000,
  answer_count: 3,
  score: 7,
  tags: ["crm", "saas"],
};

describe("parseQuestions", () => {
  test("maps the Stack Exchange API shape defensively", () => {
    const json = {
      items: [
        {
          question_id: 1,
          title: "t",
          body_markdown: "b",
          link: "https://x/1",
          owner: { display_name: "u" },
          creation_date: 100,
          answer_count: 2,
          score: 4,
          tags: ["a"],
        },
      ],
    };
    const out = parseQuestions(json);
    expect(out).toHaveLength(1);
    expect(out[0].question_id).toBe(1);
    expect(out[0].owner_name).toBe("u");
    expect(out[0].body).toBe("b");
  });

  test("tolerates missing fields and an absent items array", () => {
    expect(parseQuestions({})).toEqual([]);
    const out = parseQuestions({ items: [{ question_id: 9 }] });
    expect(out[0].owner_name).toBe("anonymous");
    expect(out[0].title).toBe("");
  });

  test("drops entries without a question id", () => {
    const out = parseQuestions({ items: [{ title: "no id" }] });
    expect(out).toEqual([]);
  });
});

describe("toOpportunity", () => {
  const opp = toOpportunity(sample, ["alternative à salesforce"]);

  test("maps to a forum-platform opportunity with a stable id and URL", () => {
    expect(opp.id).toBe("se-12345");
    expect(opp.platform).toBe("forum");
    expect(opp.sourceUrl).toBe("https://stackoverflow.com/questions/12345");
    expect(opp.username).toBe("jane_dev");
  });

  test("scores buyer intent within bounds and sets urgency", () => {
    expect(opp.intentScore).toBeGreaterThanOrEqual(40);
    expect(opp.intentScore).toBeLessThanOrEqual(99);
    expect(["low", "medium", "high"]).toContain(opp.urgency);
    expect(opp.conversionProbability).toBeGreaterThan(0);
  });

  test("tags the source and the question tags", () => {
    expect(opp.tags).toContain("stackexchange");
    expect(opp.tags.length).toBeLessThanOrEqual(5);
  });

  test("truncates a long excerpt", () => {
    const long = { ...sample, body: "x".repeat(500) };
    const o = toOpportunity(long, []);
    expect(o.messageExcerpt.length).toBeLessThanOrEqual(281);
  });
});
