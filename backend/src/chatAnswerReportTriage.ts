import { z } from "zod";

import { closePool, query } from "./db";

class TriageError extends Error {}

const pageSize = 50;
const usage = "사용법 npm run inventory:answer-reports [-- --offset N | -- --show <reportId> | -- --reviewed <reportId>]";

async function main(args: string[]) {
  const [action, value] = args;
  if (!args.length || (args.length === 2 && action === "--offset" && /^\d+$/.test(value) && Number.isSafeInteger(Number(value)))) {
    const offset = args.length ? Number(value) : 0;
    const { rows } = await query(`
      select id, message_id as "messageId", reason, created_at as "createdAt"
      from chat_answer_reports where reviewed_at is null
      order by created_at, id limit $1 offset $2
    `, [pageSize + 1, offset]);
    return { reports: rows.slice(0, pageSize), hasMore: rows.length > pageSize };
  }

  if (args.length !== 2 || !z.string().uuid().safeParse(value).success || !["--show", "--reviewed"].includes(action)) {
    throw new TriageError(usage);
  }

  const { rows: [report] } = action === "--show"
    ? await query(`
        select report.id, report.reason, report.detail, report.created_at as "createdAt",
          report.reviewed_at as "reviewedAt", message.id as "messageId", message.content as answer, message.citations
        from chat_answer_reports report join chat_messages message on message.id = report.message_id
        where report.id = $1
      `, [value])
    : await query(`
        update chat_answer_reports set reviewed_at = coalesce(reviewed_at, now())
        where id = $1 returning id, reviewed_at as "reviewedAt"
      `, [value]);
  if (!report) throw new TriageError("신고 접수증을 찾을 수 없습니다.");
  return report;
}

main(process.argv.slice(2)).then((result) => {
  console.log(JSON.stringify(result, null, 2));
}).catch((error: unknown) => {
  console.error(error instanceof TriageError ? error.message : "답변 신고를 처리하지 못했습니다. DB 연결과 관리 권한을 확인하세요.");
  process.exitCode = 1;
}).finally(() => closePool());
