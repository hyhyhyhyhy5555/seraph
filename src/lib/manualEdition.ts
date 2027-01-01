import type { ManualOverviewRevision } from "./api";

export function editionLabel(revision: ManualOverviewRevision) {
  const language = revision.languageCode === "ko" ? "한국어" : revision.languageCode === "en" ? "영어" : revision.languageCode;
  return [...new Set([revision.versionLabel, revision.softwareVersion, language, revision.pageCount && `${revision.pageCount}쪽`])]
    .filter(Boolean).join(" · ") || "판본";
}

export function editionChoicesFor(revisions: ManualOverviewRevision[]) {
  const labels = revisions.map(editionLabel);
  return revisions.map((revision, index) => {
    const label = labels[index];
    const suffix = labels.indexOf(label) === labels.lastIndexOf(label) ? "" : ` · 판본 ${index + 1}`;
    return { revision, label: label + suffix, suffix };
  });
}
