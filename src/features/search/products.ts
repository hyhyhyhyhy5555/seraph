import type { ImageSourcePropType } from "react-native";

import type { Category } from "@/lib/api";

// These are shortcuts, not a replacement for the server's full category tree.
export const products = [
  { label: "세탁기", names: ["세탁기"], image: require("../../../assets/guide/c0.jpg") },
  { label: "냉장고", names: ["냉장고"], image: require("../../../assets/guide/c1.jpg") },
  { label: "에어컨", names: ["에어컨"], image: require("../../../assets/guide/c2.jpg") },
  { label: "TV", names: ["TV", "텔레비전"], image: require("../../../assets/guide/c3.jpg") },
  { label: "청소기", names: ["진공청소기", "청소기"], image: require("../../../assets/guide/c4.jpg") },
  { label: "공기청정기", names: ["공기청정기"], image: require("../../../assets/guide/c5.jpg") },
  { label: "밥솥", names: ["밥솥", "전기밥솥", "전기압력밥솥"], image: require("../../../assets/guide/c6.jpg") },
  { label: "노트북", names: ["노트북"], image: require("../../../assets/guide/c7.jpg") },
  { label: "휴대폰", names: ["스마트폰", "휴대폰"], image: require("../../../assets/guide/c8.jpg") }
];

function productFor(name: string) {
  const key = name.replace(/\s/g, "").toUpperCase();
  return products.find(product => product.names.includes(key));
}

export function getProductImage(name: string): ImageSourcePropType | undefined {
  return productFor(name)?.image;
}

export function findProductCategory(categories: Category[], label: string) {
  const product = productFor(label);
  if (!product) return;
  for (const major of categories) {
    const sub = major.children.find(child =>
      productFor(child.name) === product && (child.manualCount > 0 || child.children.length > 0)
    );
    if (sub) return { major, sub };
  }
}
