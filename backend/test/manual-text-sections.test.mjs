import assert from "node:assert/strict";
import { test } from "node:test";

const { manualTextSchema } = await import("../src/importers/manualText.ts");

const manual = {
  title: "테스트 안내",
  categorySlugPath: "computer",
  rightsStatus: "user_provided",
  pages: [],
  sections: [{ sectionKey: "power", title: "전원", level: 1, ordinal: 0 }],
  chunks: [{ sectionKey: "power", content: "전원 버튼을 누릅니다." }]
};

test("accepts an unpaginated manual with explicit section chunks", () => {
  const parsed = manualTextSchema.parse(manual);
  assert.deepEqual(parsed.pages, []);
  assert.equal(parsed.pageCount, undefined);
});

test("rejects unpaginated imports with missing sections, chunks or conflicting page information", () => {
  for (const changes of [
    { sections: [] },
    { chunks: [] },
    { pageCount: 1 },
    { chunks: [{ ...manual.chunks[0], pageStart: 1 }] },
    { sections: [{ ...manual.sections[0], pageEnd: 1 }] },
    { chunks: [{ ...manual.chunks[0], sectionKey: "missing" }] }
  ]) {
    assert.equal(manualTextSchema.safeParse({ ...manual, ...changes }).success, false);
  }
});

test("accepts model options only when each is a distinct registered alias", () => {
  const input = { ...manual, applicableModels: ["Series 5", "Series 7"] };
  const chatModelOptions = ["Series 7", "Series 5"];
  assert.deepEqual(manualTextSchema.parse({ ...input, revisionMetadata: { chatModelOptions } }).revisionMetadata.chatModelOptions, chatModelOptions);

  for (const invalid of [["Series 8"], ["Series 5", "series ５"], [" "], "Series 5"]) {
    const result = manualTextSchema.safeParse({ ...input, revisionMetadata: { chatModelOptions: invalid } });
    assert.equal(result.success, false);
    assert.deepEqual(result.error.issues[0].path, ["revisionMetadata", "chatModelOptions"]);
  }
});
