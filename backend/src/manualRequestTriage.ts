import { closePool } from "./db";
import { listManualRequestGroups, markManualRequestGroupAdded } from "./manualRequestTriageQueries";

const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;

class TriageError extends Error {}

function printResult(result: unknown) {
  console.log(JSON.stringify(result, null, 2));
}

async function main(args: string[]) {
  const [action, first, second] = args;
  const markAdded = args.length === 3 && action === "--mark-added" && uuid.test(first) && uuid.test(second);
  const offset = args.length === 2 && action === "--offset" && /^\d+$/.test(first) ? Number(first) : undefined;
  if (args.length && !markAdded && !Number.isSafeInteger(offset)) {
    throw new TriageError("사용법 npm run inventory:requests [-- --offset N | -- --mark-added <requestId> <manualId>]");
  }

  try {
    if (!markAdded) {
      printResult(await listManualRequestGroups(offset));
      return;
    }

    const result = await markManualRequestGroupAdded(first, second);
    if (result.updatedCount === 0) {
      throw new TriageError("요청 묶음과 공개 가능한 설명서가 일치하지 않습니다. 대기 목록을 다시 조회하세요.");
    }
    printResult({ ...result, manualId: second, status: "added" });
  } finally {
    await closePool();
  }
}

main(process.argv.slice(2)).catch((error: unknown) => {
  console.error(error instanceof TriageError ? error.message : "설명서 요청을 처리하지 못했습니다. DB 연결과 관리 권한을 확인하세요.");
  process.exitCode = 1;
});
