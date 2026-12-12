import assert from "node:assert/strict";
import { createRequire, Module } from "node:module";
import { test } from "node:test";

const require = createRequire(import.meta.url);

test("the nine illustrated shortcuts use the corresponding catalog names and real asset paths", (t) => {
  const load = Module._load;
  t.mock.method(Module, "_load", function (name, ...args) {
    if (name.endsWith(".jpg")) return require.resolve(name);
    return load.call(this, name, ...args);
  });
  const { products, findProductCategory, getProductImage } = require("./products.ts");
  const names = ["세탁기", "냉장고", "에어컨", "TV", "진공 청소기", "공기 청정기", "전기밥솥", "노트북", "스마트폰"];
  const children = names.map(name => ({ name, children: [], manualCount: 1 }));
  const tree = [{ name: "제품", children }];
  assert.equal(new Set(products.map(p => p.image)).size, 9);
  for (const [index, product] of products.entries()) {
    assert.equal(findProductCategory(tree, product.label)?.sub, children[index]);
    assert.equal(getProductImage(names[index]), product.image);
  }
  children[1].manualCount = 0;
  assert.equal(findProductCategory(tree, "냉장고"), undefined);
  assert.equal(findProductCategory(tree, "냉동고"), undefined);
  assert.equal(findProductCategory([], "밥솥"), undefined);
});
