import { query } from "./db";
import { publishedManualRights, searchableRevisionFilter, searchableRevisionStatuses } from "./manualReadiness";
import { modelKeySql } from "./modelIdentity";

type ManualRequestGroupStatus = "needs_details" | "missing" | "pending" | "ambiguous" | "ready";

export type ManualRequestGroup = {
  requestId: string;
  productName: string;
  manufacturerName: string | null;
  modelName: string | null;
  requestCount: number;
  openCount: number;
  searchingCount: number;
  oldestAt: string;
  status: ManualRequestGroupStatus;
  manualId: string | null;
};

function normalizedKey(column: string) {
  return `nullif(lower(btrim(regexp_replace(normalize(${column}, NFKC), '[[:space:]]+', ' ', 'g'))), '')`;
}

function reviewedGroupsSql(selectedGroup = false) {
  return `
    with pending as (
      select id, product_name, manufacturer_name, model_name, status, created_at,
        ${normalizedKey("product_name")} as product_key,
        ${normalizedKey("manufacturer_name")} as manufacturer_key,
        nullif(${modelKeySql("model_name")}, '') as model_key
      from manual_requests
      where status in ('open', 'searching')
    ), grouped as (
      select
        (array_agg(id order by created_at, id))[1] as request_id,
        manufacturer_key, model_key,
        case when model_key is null then product_key end as fallback_product_key,
        count(*)::int as request_count,
        (count(*) filter (where status = 'open'))::int as open_count,
        (count(*) filter (where status = 'searching'))::int as searching_count
      from pending
      group by manufacturer_key, model_key, case when model_key is null then product_key end
    ), reviewed as (
      select grouped.*,
        case when catalog.manual_count = 1 then catalog.manual_id end as manual_id,
        case
          when grouped.manufacturer_key is null or grouped.model_key is null then 'needs_details'
          when catalog.manual_count = 0 then 'missing'
          when catalog.manual_count > 1 then 'ambiguous'
          when catalog.public_ready then 'ready'
          else 'pending'
        end as review_status
      from grouped
      cross join lateral (
        select count(*) as manual_count, min(id::text)::uuid as manual_id, bool_or(public_ready) as public_ready
        from (
          select manual.id, bool_or(
            manual.rights_status = any($1::text[]) and ${searchableRevisionFilter("$1::text[]", "$2::text[]")}
          ) as public_ready
          from manuals manual
          join manufacturers manufacturer on manufacturer.id = manual.manufacturer_id
          left join manual_revisions revision on revision.manual_id = manual.id
          where ${normalizedKey("manufacturer.name")} = grouped.manufacturer_key
            and (
              ${modelKeySql("manual.model_name")} = grouped.model_key
              or exists (
                select 1 from manual_applicability applicable
                where applicable.revision_id = revision.id
                  and ${modelKeySql("applicable.model_name")} = grouped.model_key
              )
            )
          group by manual.id
        ) matches
      ) catalog
      ${selectedGroup ? "where grouped.request_id = $3::uuid" : ""}
    )`;
}

function displayLabel(value: string) {
  return value.normalize("NFKC")
    .replace(/[\u0000-\u001f\u007f-\u009f\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/gu, " ")
    .replace(/\s+/gu, " ")
    .trim();
}

export async function listManualRequestGroups(offset = 0): Promise<ManualRequestGroup[]> {
  const { rows } = await query<ManualRequestGroup>(`${reviewedGroupsSql()}
    select
      reviewed.request_id as "requestId",
      pending.product_name as "productName",
      pending.manufacturer_name as "manufacturerName",
      pending.model_name as "modelName",
      reviewed.request_count as "requestCount",
      reviewed.open_count as "openCount",
      reviewed.searching_count as "searchingCount",
      to_char(pending.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') as "oldestAt",
      reviewed.review_status as status,
      reviewed.manual_id as "manualId"
    from reviewed
    join pending on pending.id = reviewed.request_id
    order by
      case reviewed.review_status when 'needs_details' then 1 when 'ready' then 2 else 0 end,
      reviewed.request_count desc, pending.created_at, reviewed.request_id
    limit 50 offset $3::bigint
  `, [publishedManualRights, searchableRevisionStatuses, offset]);

  return rows.map((row) => ({
    ...row,
    productName: displayLabel(row.productName),
    manufacturerName: displayLabel(row.manufacturerName ?? "") || null,
    modelName: displayLabel(row.modelName ?? "") || null
  }));
}

export async function markManualRequestGroupAdded(requestId: string, manualId: string) {
  const { rowCount } = await query(`${reviewedGroupsSql(true)}, selected as (
    select id, manufacturer_name, model_name
    from manual_requests
    where id = $3::uuid and status in ('open', 'searching')
    for update
  )
    update manual_requests request
    set status = 'added'
    from reviewed join selected on selected.id = reviewed.request_id
    where reviewed.review_status = 'ready' and reviewed.manual_id = $4::uuid
      and ${normalizedKey("selected.manufacturer_name")} = reviewed.manufacturer_key
      and ${modelKeySql("selected.model_name")} = reviewed.model_key
      and request.status in ('open', 'searching')
      and ${normalizedKey("request.manufacturer_name")} = reviewed.manufacturer_key
      and ${modelKeySql("request.model_name")} = reviewed.model_key
  `, [publishedManualRights, searchableRevisionStatuses, requestId, manualId]);

  return { updatedCount: rowCount ?? 0 };
}
