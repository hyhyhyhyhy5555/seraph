# 04. PostgreSQL과 Express API 배포

## 목표

DB는 영구 저장하고 API는 교체 가능한 컨테이너로 만든다. 마이그레이션 CLI와 Job 템플릿은 저장소에 있다. DB와 API 선언 예시를 실제 환경 값으로 채워 `seraph-staging`에서 전 과정을 검증한다.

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
kubectl -n seraph-staging create secret generic seraph-migration-env \
  --from-env-file="${MIGRATION_ENV_FILE:?마이그레이션 환경 파일 경로를 지정하세요}"
```

DB 리소스는 `seraph-db-admin`의 두 키를 참조한다. 별도 DB 앱 역할을 만든 뒤 API 파일의 `PGHOST=seraph-postgres`, `PGPORT=5432`, `PGDATABASE`, `PGUSER`, `PGPASSWORD`를 해당 환경에 맞춘다. 현재 백엔드는 개별 PG 변수를 지원한다. [K3s 설치 단계](03-쿠버네티스구축.md#2-단일-서버-설치)에서 Secret 저장 시 암호화 상태를 확인하고 역할별 접근 권한을 제한한다.

마이그레이션 환경 파일에는 명시적인 관리자 접속 URI를 `MIGRATION_DATABASE_URL`로 넣는다. 이 주소는 staging DB 서비스와 초기화·변경 권한이 있는 역할을 가리킨다. 앱 실행 환경과는 다른 Secret을 써서 마이그레이션 Pod에만 주입한다.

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

마이그레이션 실행기는 한 DB 연결의 advisory lock을 확보하고 `db/migrations`의 연속된 버전을 순서대로 처리한다. 파일명, SHA-256, 적용 시각과 기존 이력 등록 여부를 `public.schema_migrations`에 저장한다. 이력과 파일이 일치하는 버전은 건너뛴다. 파일별 SQL과 기록을 한 트랜잭션에서 적용하며, 한 파일이 실패하면 그 파일을 롤백하고 이후 파일 적용을 중단한다. 새 파일에는 트랜잭션 안에서 실행할 수 있는 SQL을 넣는다. [실행기](../backend/src/migrate.ts) · [PostgreSQL 잠금](https://www.postgresql.org/docs/17/explicit-locking.html#ADVISORY-LOCKS)

### 새 DB에서 시작

새 staging DB는 SQL 자동 초기화 없이 기동하고 Job에서 `001`부터 적용한다. 배포할 이미지에 같은 커밋의 실행기와 SQL 파일이 함께 들어 있는지 확인한다. 개발 Compose는 첫 볼륨 기동 시 initdb로 SQL을 적용하므로, Compose에서 초기화한 개발 DB는 아래 기존 DB 절차를 따른다. [Compose 기준선](02-컨테이너기준선.md)

맥북에서 빈 DB에 실행할 때는 저장소 루트에서 아래 명령을 시작하고 준비한 `MIGRATION_DATABASE_URL`을 입력한다.

```bash
(
  set -eu
  read -rs MIGRATION_DATABASE_URL
  export MIGRATION_DATABASE_URL
  npm run db:migrate
)
```

### 기존 DB 이력 등록

initdb 또는 수동 SQL로 구성한 DB는 백업과 복원 가능 여부를 확인하고, 적용 기록으로 마지막 버전을 판단한다. 아래 옵션을 최초 한 번 지정하면 확인한 버전까지 `adopted`로 기록하고 이후 파일만 실행한다. 스키마 검사는 필수 구조와 상위 버전의 흔적을 확인한다. 과거에 실행한 SQL과 전체 스키마의 일치 여부는 기존 배포 증적에서 확인한다.

| 확인한 기존 버전 | 최초 실행 옵션 | 이력 등록 뒤 현재 적용할 파일 |
| --- | --- | --- |
| `009` | `--baseline=009` | `010`부터 실행 |
| `010` | `--baseline=010` | `011`부터 실행 |
| `011` | `--baseline=011` | `012`부터 실행 |

예를 들어 `010`을 확인했다면 맥북에서는 `npm run db:migrate -- --baseline=010`, Job에서는 컨테이너 인자에 `--baseline=010`을 지정한다. 이력이 등록되면 다음 실행에 기본 명령을 사용한다. 기존 대화 행은 `011` 적용 뒤에도 보존되며, 새 API에서 이전 토큰 없는 대화는 새로 시작한다. [채팅 API](../docs/backend-api.md#post-apichatask)

설명서 요청 내역을 제공하는 API를 배포하기 전에 `016`까지 적용한다. `016`은 기존 접수 행을 유지하며 이후 접수에 조회 토큰을 발급할 수 있게 한다. [설명서 요청 상태 API](../docs/backend-api.md#get-apimanual-requestsid)

### K3s 마이그레이션 Job

[Job 템플릿](../deploy/k3s/migration-job.yaml)의 이미지 값을 맥북에서 빌드해 검증한 digest로 바꾼 사본을 준비한다. 기존 DB를 최초 등록할 때는 위 표의 옵션도 추가한다. 그램에서 대상 namespace와 DB 주소를 확인한 뒤 Job을 실행하고, 완료를 확인한 다음 API를 배포한다.

```bash
(
  set -eu
  job=$(kubectl -n seraph-staging create -f "${SERAPH_MIGRATION_JOB_FILE:?Job 파일을 지정하세요}" -o name)
  if kubectl -n seraph-staging wait --for=condition=complete --timeout=16m "$job"; then
    kubectl -n seraph-staging logs "$job"
  else
    kubectl -n seraph-staging describe "$job"
    kubectl -n seraph-staging logs "$job" || true
    exit 1
  fi
)
```

실패한 경우 Job 로그에서 첫 실패 파일과 SQLSTATE를 확인하고 `schema_migrations`의 마지막 행과 대조한다. 원인을 해결한 뒤 새 Job을 실행한다. 이력 등록이 이미 성공했다면 기본 명령을 사용한다. `002`에 포함된 개발용 샘플은 운영 공개 목록에서 제외하는지 확인한다. 실제 그램 Job 검증은 [OPS-06](../docs/agent/todo.md)에 남아 있다.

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
3. 마이그레이션 Job 완료 후 SQL 적용 이력과 [필수 테이블·확장 조회](02-컨테이너기준선.md#3-실행과-기본-검사) 결과를 확인한다.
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
- [x] 마이그레이션 이력·체크섬·동시 실행 잠금의 맥북 PostgreSQL 검증
- [ ] 그램 staging에서 마이그레이션 Job 실행과 API 배포 순서 확인
- [ ] /live와 /health probe 분리
- [ ] Pod 재생성 후 데이터 유지
- [ ] staging/prod 격리 확인
- [ ] API 이전 이미지와 DB 호환성 확인
