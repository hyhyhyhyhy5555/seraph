export const publishedManualRights = ["allowed", "licensed"];
export const developmentManualRights = [...publishedManualRights, "user_provided"];
export const searchableRevisionStatuses = ["parsed", "ready"];
export const pendingManualStatuses = ["pending", "processing"];
export const pendingRevisionStatuses = [...pendingManualStatuses, "parsed", "embedding"];

export function searchableRevisionFilter(rightsParam: string, statusesParam: string) {
  return `revision.rights_status = any(${rightsParam})
    and revision.ingestion_status = any(${statusesParam})
    and exists (
      select 1 from manual_chunks
      where manual_chunks.manual_id = revision.manual_id and manual_chunks.revision_id = revision.id
    )`;
}
