# 04. PostgreSQL과 Express API 배포

## 목표

DB는 영구 저장하고 API는 교체 가능한 컨테이너로 만든다. 이 문서의 YAML은 앞으로 작성할 배포 파일의 예시다. 아직 실제 배포가 구현된 상태는 아니다. 처음에는 `seraph-staging`에서 전 과정을 검증한다.

## 1. 먼저 정할 값

- namespace: staging부터, 이후 prod
- DB 이미지: `pgvector/pgvector:pg17`을 검증한 digest로 고정
- DB PVC 용량·StorageClass·백업 위치: 사양 확인 후 결정
- API 이미지: 현재 커밋 기반 태그 또는 자체 Registry digest
- API CPU·RAM requests/limits: 초기값으로 시작해 실측
- CORS origin: 실제 웹 호스트 또는 준비용 명시 값, wildcard로 두지 않음

## 2. Secret 만들기

DB 관리자와 앱용 계정을 분리하는 것을 목표로 한다. PostgreSQL 초기 POSTGRES_USER는 높은 권한 계정이므로 장기 API 연결에 그대로 쓰지 않는다. 초기화/마이그레이션 전용 계정과 앱의 읽기·쓰기 권한을 구분한다.

보안 입력 방법 예시:

1. VM의 저장소 밖 관리 디렉터리를 만들고 권한을 700으로 설정한다.
2. 편집기로 DB 비밀번호 파일과 API 환경 파일을 만들고 권한 600으로 둔다.
3. 비밀번호 파일은 값만 담고 끝에 줄바꿈을 넣지 않는다. 파일 내용을 출력하거나 터미널 인자로 비밀번호를 넘기지 않는다.
4. 그램 Ubuntu VM에서 파일 경로와 DB 관리자 역할 이름을 환경 변수에 지정한 뒤 Secret을 만든다.

```bash
kubectl -n seraph-staging create secret generic seraph-db-admin \
  --from-literal=POSTGRES_USER="${DB_ADMIN_USER:?DB 관리자 역할 이름을 지정하세요}" \
  --from-file=POSTGRES_PASSWORD="${DB_PASSWORD_FILE:?비밀번호 파일 경로를 지정하세요}"
kubectl -n seraph-staging create secret generic seraph-api-env \
  --from-env-file="${API_ENV_FILE:?API 환경 파일 경로를 지정하세요}"
```

DB 리소스는 `seraph-db-admin`의 두 키를 참조한다. 별도 DB 앱 역할을 만든 뒤 API 파일의 `PGHOST=seraph-postgres`, `PGPORT=5432`, `PGDATABASE`, `PGUSER`, `PGPASSWORD`를 해당 환경에 맞춘다. 현재 백엔드는 개별 PG 변수를 지원한다. [K3s 설치 단계](03-쿠버네티스구축.md#2-단일-서버-설치)에서 Secret 저장 시 암호화 상태를 확인하고 역할별 접근 권한을 제한한다.

## 3. DB 리소스 설계

- 일반 ClusterIP Service `seraph-postgres`: 앱의 DB 접속 주소, port 5432.
- headless Service `seraph-postgres-headless`: StatefulSet `serviceName`과 일치.
- StatefulSet `seraph-postgres`, replicas 1.
- volumeClaimTemplates, ReadWriteOnce, local-path 초기 선택.
- mountPath `/var/lib/postgresql/data`, PGDATA는 그 아래 하위 폴더로 지정 가능.
- POSTGRES_DB=seraph, 초기 관리자 계정·암호는 Secret.
- readiness/startup은 `pg_isready -h 127.0.0.1`로 최종 TCP 서버를 확인한다. 초기화용 로컬 소켓과 구분하고 기동 시간을 충분히 준다.
- DB는 NodePort·LoadBalancer·hostPort로 공개하지 않음.

PVC와 StatefulSet의 파일은 별도 관리한다. StatefulSet 삭제와 PVC 삭제의 효과를 확인하고 운영 PVC는 배포 정리 스크립트에 넣지 않는다.

## 4. 최초 스키마와 이후 마이그레이션

초기 staging에서는 **빈 DB를 기동한 후 별도 마이그레이션 작업으로 001~011을 적용한다.** 이 SQL 묶음은 Compose 개발용 initdb에도 쓰이므로 DB마다 초기 적용 경로를 하나만 선택한다. 초기화 두 경로의 `001`~`009` 검증 결과는 작업 기록에 남아 있다. 운영 Job 구현은 TODO의 `OPS-06`에서 추적한다. [빈 DB 적용 기록](12-작업기록과점검표.md#2026-12-09-빈-db와-compose-재생성-검증)

현재 SQL은 모든 파일의 재실행 안전성이 보장된 마이그레이션 도구가 아니다. 다음 구현이 먼저 필요하다.

1. schema_migrations에 파일명·checksum·적용 시간 저장.
2. DB advisory lock 등으로 동시에 두 배포가 migration하지 못하게 함.
3. 이미 적용된 파일은 건너뛰고 checksum이 달라지면 중단.
4. 새 SQL 파일만 오름차순으로 적용.
5. 트랜잭션 가능 SQL과 별도 실행이 필요한 SQL 구분.
6. 실패한 파일을 성공 처리하지 않음.
7. 빈 DB·기존 DB 양쪽에서 검증.

아래 수동 예시는 **완전히 새 staging DB에 한 번만** 사용한다. 배포할 커밋의 `001`~`011` SQL을 VM의 관리 디렉터리로 전달한다. 그램 Ubuntu VM에서 `MIGRATIONS_DIR`에 해당 디렉터리를, `DB_ADMIN_USER`에 초기 DB 관리자 역할 이름을 지정한다. `seraph-postgres-0`에 로컬 소켓으로 접속할 수 있는지 먼저 확인한다.

```bash
(
  set -eu
  : "${MIGRATIONS_DIR:?SQL 디렉터리를 지정하세요}" "${DB_ADMIN_USER:?DB 관리자 역할 이름을 지정하세요}"
  set -- "$MIGRATIONS_DIR"/00[1-9]_*.sql "$MIGRATIONS_DIR"/01[01]_*.sql
  if [ "$#" -ne 11 ] || [ ! -f "${11}" ]; then
    printf '001~011 SQL 파일 11개를 확인하세요.\n' >&2
    exit 1
  fi

  for sql_file in "$@"; do
    if kubectl -n seraph-staging exec -i seraph-postgres-0 -- \
      psql -X -v ON_ERROR_STOP=1 --single-transaction --file=- \
        -U "$DB_ADMIN_USER" -d seraph < "$sql_file"; then
      printf '적용 완료: %s\n' "${sql_file##*/}"
    else
      status=$?
      printf '적용 실패: %s (종료 코드 %s)\n' "${sql_file##*/}" "$status" >&2
      exit "$status"
    fi
  done
)
```

이 예시는 각 파일을 별도 트랜잭션으로 적용한다. 실패한 파일은 롤백되며 앞서 성공한 파일은 남는다. 실패 시 마지막 적용 완료 파일, 로그, 실제 스키마를 대조한다. 검증을 처음부터 반복할 때는 새 격리 DB를 사용한다. 이후 트랜잭션 밖에서 실행해야 하는 SQL은 별도 실행 단위로 다룬다.

### 기존 DB에 로컬 임베딩 테이블 추가

`009`까지 적용한 기존 DB에서는 백업과 복원 가능 여부를 확인한 뒤 `010_local_manual_embeddings.sql`을 적용하고 다음 절의 `011`로 진행한다. `010`은 로컬 벡터용 테이블과 인덱스를 추가한다. 아래는 저장소 루트에서 실행하는 개발 Compose 예시다. staging에서는 같은 파일을 위의 `kubectl exec` 방식으로 대상 DB에 전달한다. API에 로컬 임베딩을 설정하면 `/health`가 `local_manual_embeddings` 테이블도 확인한다. [마이그레이션](../db/migrations/010_local_manual_embeddings.sql) · [로컬 모델 설정](06-로컬AI와데이터.md#2-로컬-임베딩-설정)

```bash
docker compose exec -T postgres psql -X -v ON_ERROR_STOP=1 --single-transaction \
  -U seraph -d seraph --file=- < db/migrations/010_local_manual_embeddings.sql
docker compose exec -T postgres psql -X -U seraph -d seraph \
  -c "SELECT to_regclass('public.local_manual_embeddings');"
```

### 기존 DB에 채팅 세션 소유 토큰 열 추가

`010`까지 적용한 DB는 현재 볼륨을 유지하고, 백업과 복원 가능 여부를 확인한 뒤 새 API를 기동하기 전에 `011_chat_session_owner_token.sql`만 적용한다. 이 파일은 `chat_sessions`에 NULL을 허용하는 `owner_token_hash` 열을 추가한다. 기존 세션과 메시지 행은 보존된다. 이전에 토큰 없이 사용하던 클라이언트는 공개 API에서 새 대화를 시작해야 한다. [마이그레이션 011](../db/migrations/011_chat_session_owner_token.sql)

아래는 저장소 루트에서 실행하는 개발 Compose 예시다. staging에서는 같은 SQL 파일을 위의 `kubectl exec` 방식으로 대상 DB에 전달한다.

```bash
docker compose exec -T postgres psql -X -v ON_ERROR_STOP=1 --single-transaction \
  -U seraph -d seraph --file=- < db/migrations/011_chat_session_owner_token.sql
docker compose exec -T postgres psql -X -U seraph -d seraph \
  -c "SELECT data_type, is_nullable FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'chat_sessions' AND column_name = 'owner_token_hash';"
```

조회 결과가 `bytea`, `YES`인지 확인한다. 새 API를 기동한 뒤 `/health`가 `200`을 반환하는지 확인한다.

운영에는 이력·checksum·동시 실행 잠금을 갖춘 Job이 필요하다. `002`에는 운영에 넣을 기준 카테고리와 개발용 샘플이 섞여 있으므로 운영 초기화에서 무엇을 넣을지 Job 구현 시 분리한다. 실제 Job은 `OPS-06`에서 추적한다.

## 5. API 구성

ConfigMap 후보:

```text
NODE_ENV=production
PORT=4000
CORS_ORIGINS=https://<WEB_HOST>
TRUST_PROXY=<VERIFIED_PROXY_SETTING>
API_AI_REQUESTS_PER_MINUTE=60
API_SUBMISSIONS_PER_MINUTE=20
```

현재 TRUST_PROXY는 boolean 설정뿐이다. 무조건 true를 넣기 전에 Ingress만 API에 접근 가능한지 확인한다. 향후 신뢰 프록시 범위/홉 수 설정을 지원하도록 개선하고 X-Forwarded-For 위조 테스트를 한다.

두 요청 한도는 API 복제본 한 개에 적용되는 기본값이다. 실제 배포 전 staging의 모델 처리량과 요청 지연을 기준으로 조정한다. [한도와 검증 조건](08-보안모니터링백업.md#2-api-방어-점검)

초기 Deployment 예시는 `seraph-api-config` ConfigMap과 앞서 만든 `seraph-api-env` Secret을 참조한다. 맥북에서 대상 이미지의 숫자 UID/GID를 먼저 확인한다. 아래 `1000` 값은 두 결과가 모두 `1000`일 때 쓰는 예시다.

```bash
docker run --rm --platform linux/amd64 --entrypoint sh seraph-backend:lab-001 \
  -c 'id -u node && id -g node'
```

Dockerfile에는 사용자 이름 `node`가 지정돼 있다. 숫자 UID가 Pod 설정에 없으면 kubelet이 이미지의 사용자 이름만으로 비루트 여부를 확인하지 못할 수 있다. 실제 값이 다르면 아래 `runAsUser`와 `runAsGroup`을 맞춘다. [kubelet 비루트 검사](https://github.com/kubernetes/kubernetes/blob/master/pkg/kubelet/kuberuntime/security_context_others.go)

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: seraph-api
  namespace: seraph-staging
spec:
  replicas: 1
  selector:
    matchLabels:
      app: seraph-api
  template:
    metadata:
      labels:
        app: seraph-api
    spec:
      automountServiceAccountToken: false
      securityContext:
        runAsNonRoot: true
        runAsUser: 1000
        runAsGroup: 1000
        seccompProfile:
          type: RuntimeDefault
      containers:
        - name: api
          image: seraph-backend:lab-001
          imagePullPolicy: IfNotPresent
          ports:
            - name: http
              containerPort: 4000
          envFrom:
            - configMapRef:
                name: seraph-api-config
            - secretRef:
                name: seraph-api-env
          resources:
            requests:
              cpu: 100m
              memory: 256Mi
            limits:
              cpu: '1'
              memory: 768Mi
          securityContext:
            allowPrivilegeEscalation: false
            capabilities:
              drop: [ALL]
          startupProbe:
            httpGet:
              path: /live
              port: http
            failureThreshold: 30
            periodSeconds: 2
          livenessProbe:
            httpGet:
              path: /live
              port: http
            periodSeconds: 10
            timeoutSeconds: 3
          readinessProbe:
            httpGet:
              path: /health
              port: http
            periodSeconds: 5
            timeoutSeconds: 3
```

CPU·메모리는 검증 전 초기값이다. PDF 처리·임베딩을 API 안에 무제한으로 넣지 않는다. DB 장애는 readiness를 내리되 liveness로 API를 반복 재시작하지 않는다.

Service 예시:

```yaml
apiVersion: v1
kind: Service
metadata:
  name: seraph-api
  namespace: seraph-staging
spec:
  selector:
    app: seraph-api
  ports:
    - name: http
      port: 80
      targetPort: http
```

## 6. 배포와 검증 순서

그램 Ubuntu VM에서 전용 kubeconfig와 `seraph-staging`을 확인한다. DB·Job 선언은 준비한 환경의 실제 파일을 사용한다.

1. namespace → Secret·ConfigMap → DB Service·StatefulSet·PVC 순으로 적용한다.
2. DB가 Ready인지, 최종 TCP 서버에 해당 환경의 DB 역할로 접속해 SQL을 실행할 수 있는지 확인한다.
3. 실습은 위 빈 DB 절차, 반복 배포는 `OPS-06`의 migration Job을 사용한다. SQL 적용 이력과 [필수 테이블·확장 조회](02-컨테이너기준선.md#3-실행과-기본-검사) 결과를 확인한다.
4. DB 앱 계정 최소 권한 확인.
5. API Service·Deployment 적용.
6. rollout 상태 확인 후 port-forward로 테스트.

```bash
kubectl -n seraph-staging get pods,pvc,svc
kubectl -n seraph-staging rollout status deployment/seraph-api --timeout=180s
kubectl -n seraph-staging port-forward service/seraph-api 4000:80
```

다른 SSH 창에서:

```bash
curl --fail http://127.0.0.1:4000/live
curl --fail http://127.0.0.1:4000/health
curl --fail http://127.0.0.1:4000/api/categories
curl --fail http://127.0.0.1:4000/api/library-stats
```

port-forward는 임시 관리 경로다. 외부 공개 수단으로 0.0.0.0에 무조건 바인딩하지 않는다.

## 7. 데이터와 재시작 검증

권한 있는 샘플을 넣고 행 수를 기록한다. DB Pod를 정상적으로 재생성해 같은 PVC를 다시 마운트하는지 확인한다. 데이터가 남았는지 확인한다. 이는 노드 디스크 손실 복구 테스트가 아니다.

staging과 prod의 Secret·PVC·호스트명이 서로 다른지 검증한 뒤 prod에 반복 적용한다. namespace만 바꿨는데 같은 외부 DB 주소를 쓰는 실수를 피한다.

## 8. 실패 진단

| 증상 | 확인 |
| --- | --- |
| Pending | PVC Pending, StorageClass, 용량, node affinity |
| ImagePullBackOff | 이미지 태그, Registry TLS·인증, 노드별 import |
| CreateContainerConfigError | Secret·ConfigMap 이름과 키, 비루트 UID/GID 설정 |
| CrashLoopBackOff | `logs --previous`, production env, DB 인증 |
| API Ready가 안 됨 | DB host·DNS·권한·NetworkPolicy |
| migration 실패 | SQL 적용 이력·확장 권한·기존 스키마 |

```bash
kubectl -n seraph-staging describe pod "${POD_NAME:?확인할 Pod 이름을 지정하세요}"
kubectl -n seraph-staging logs deployment/seraph-api --tail=100
kubectl -n seraph-staging get events --sort-by=.lastTimestamp
```

## 완료 조건

- [ ] DB는 ClusterIP 내부 접속만 허용
- [ ] API·migration 계정 분리 및 권한 확인
- [ ] schema migration 이력·checksum·동시 실행 잠금 구현
- [ ] /live와 /health probe 분리
- [ ] Pod 재생성 후 데이터 유지
- [ ] staging/prod 격리 확인
- [ ] API 이전 이미지와 DB 호환성 확인
