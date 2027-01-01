import type { ManualOverviewRevision } from "./api";

export function editionLabel(revision: ManualOverviewRevision) {
  const language = revision.languageCode === "ko" ? "한국어" : revision.languageCode === "en" ? "영어" : revision.languageCode;
  return [...new Set([revision.versionLabel, revision.softwareVersion, language, revision.pageCount && `${revision.pageCount}쪽`])]
    .filter(Boolean).join(" · ") || "판본";
}
