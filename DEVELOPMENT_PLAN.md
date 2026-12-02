# QuizNeo 개발 계획서

> 학생들이 직접 퀴즈 문항을 출제하고, 모아진 문항으로 교실 전체가 함께 실시간 **퀴즈 챌린지(Quiz Challenge)**를 즐기는 수업용 인터랙티브 퀴즈 웹 애플리케이션

---

## 1. 프로젝트 개요

| 항목 | 내용 |
| :--- | :--- |
| **프로젝트명** | **QuizNeo** |
| **핵심 콘셉트** | 1단계 **문항 출제(학생 참여형)** → 2단계 **퀴즈 챌린지(교사 주도 실시간 동시 풀이)** |
| **주요 사용자** | **관리자(교사)**: PC 웹 브라우저 (화면 공유/프로젝터 출력 고려)<br>**학생**: 개인 태블릿 (터치 인터페이스 최적화) |
| **배포 환경** | **Synology NAS DS220+** Container Manager (Docker 단일 컨테이너, 내부 포트 **8098**, GitHub Actions GHCR + Watchtower 자동 배포) |
| **PWA 지원** | Android Chrome **WebAPK** (`manifest.webmanifest`, `sw.js`, PNG 192/512/maskable 아이콘, 원터치 앱 설치 버튼) 및 iPadOS 홈 화면 추가 지원 |
| **디자인 톤** | 밝고 경쾌한 교실 친화형 UI (블루킷/카훗 스타일), 교사 화면 사운드(BGM/효과음) ON/OFF 토글 |

---

## 2. 핵심 사용자 여정 및 기능 명세

### 2.1 관리자(교사) 인증 및 대시보드
- **단일 관리자 인증**
  - Docker 환경변수(`ADMIN_PASSWORD`) 기반 비밀번호 로그인.
  - 로그인 성공 시 `HttpOnly` 쿠키 세션 발급(학생의 `/admin` 임의 접근 차단).
- **세션 관리 대시보드**
  - **카드형 세션 목록**: 세션명, 상태 배지(대기/출제중/챌린지중/종료), **ON/OFF 스위치**, 참여 학생 수, 제출 문항 수, 생성일 표시.
  - **검색 및 필터**: 세션명 실시간 검색, 상태별(ON/OFF, 진행 단계) 필터링.
  - **세션 생성 및 내부 설정**:
    - 생성 시: 세션명, 학생 1인당 목표 문항 수(예: 1~20개), ON/OFF만 빠르게 지정하여 즉시 시작.
    - **세션 내부 '세션 설정' 모달**: 수업 중 언제든 세션명, 목표 문항 수, 허용 문항 유형, 유형별 기본 제한시간(OX 15초, 4지선다 25초, 초성 주관식 25초, 짝맞추기 35초, 순서 배열 35초)을 자유롭게 수정 가능.
    - **개별 문항 시간 오버라이드**: 문항 검수 카드의 시간 칩을 클릭해 특정 문항만 개별 제한시간을 덮어쓰거나 기본값으로 복원 가능.
    - 문항 출제 순서 옵션: 기본 **출제자 균등 배분 셔플(라운드 로빈)** 적용 + 챌린지 시작 전 교사 수동 순서 조정 가능.
  - **세션 복제(재활용)**: 기존 세션의 문항 목록을 복사해 새 세션 생성(다른 학급에서 바로 퀴즈 챌린지 진행 가능).
- **화면 공유(프로젝터) 배려 기능**
  - 교사 대시보드 상단에 **'정답 가리기(화면 공유 모드)' 토글** 제공: 문항 검수 시 학생들에게 정답이 노출되지 않도록 마스킹.
  - **QR코드 & 접속 안내 모달**: 학생 태블릿에서 바로 스캔할 수 있는 대형 QR코드와 접속 URL 표시.

### 2.2 학생 접속 및 세션 입장
- **접속 경로 (병행 지원)**
  1. 메인 URL 접속 시 현재 **ON** 상태인 세션 카드 목록 표시 → 터치하여 입장.
  2. 교사 화면의 **QR코드 스캔** 또는 직접 링크(`/join/:sessionId`)로 해당 세션 입장 화면 직행.
- **간편 로그인 및 재접속 복구**
  - **학번(숫자 4자리)** + **성명**만 입력하여 입장.
  - 태블릿 화면 꺼짐·새로고침·네트워크 끊김 발생 시, 동일 `학번 + 성명`으로 재접속하면 기존 출제 문항과 퀴즈 점수·스트릭을 자동 복구.
  - 세션이 **OFF** 상태일 경우 신규 입장 차단 및 안내 메시지 표시.

### 2.3 1단계: 문항 출제 (학생 참여)
- **단계적 출제 UX (터치 최적화)**
  1. 현재 출제 진행도 표시(예: `1 / 3 문항 제출 완료`).
  2. **문항 형식 선택 화면**: 5가지 유형 중 하나를 큰 카드로 터치하여 선택.
  3. **유형별 맞춤 작성 폼** 입력 및 유효성 검사 후 제출.
- **지원 문항 형식 (확장 5종)**

| 유형 | 출제 폼 구성 | 태블릿 풀이 UX | 채점 방식 |
| :--- | :--- | :--- | :--- |
| **1. 4지선다** | 질문 + 보기 4개 + 정답 1개 선택 | 4색 대형 터치 버튼(2x2 그리드) | 선택한 보기 일치 여부 |
| **2. OX 퀴즈** | 질문 + O / X 중 정답 선택 | 초대형 O(파랑) / X(빨강) 버튼 | O/X 일치 여부 |
| **3. 초성 힌트 주관식** | 질문 + 정답 입력 시 **한글 초성 자동 추출**(수정 가능) + 허용 오타/복수 정답(선택) | 초성 힌트 배지 표시 + 텍스트 입력창 | 공백 제거·대소문자 무시 일치 여부 |
| **4. 짝맞추기 연결** | 질문 + 좌/우 쌍 3~4개 입력 | 좌측 항목 탭 → 우측 항목 탭하여 같은 색 번호/배지로 연결(드래그 없이 터치만으로 간편 조작) | 모든 쌍 정확히 매칭 시 정답 |
| **5. 순서 배열** | 질문 + 올바른 순서대로 항목 3~4개 입력 | 셔플된 카드를 순서대로 터치하여 번호 부여(또는 위/아래 화살표 버튼으로 이동) | 최종 배열 순서 완전 일치 시 정답 |

- **교사 실시간 모니터링 & 문항 검수**
  - 학생별 제출 현황판: 접속 학생 목록, 각 학생의 `제출 수 / 목표 수` 진행률 실시간 업데이트.
  - 제출 문항 실시간 피드:
    - 문항 미리보기 및 **포함/제외 토글**(부적절·중복 문항 즉시 제외).
    - **교사 직접 수정**(오타, 잘못된 정답, 초성 힌트 보정).
    - 교사가 직접 보너스 문항 추가 가능(선택 편의 기능).
  - **유연한 시작**: 모든 학생이 목표 개수를 채우지 않았더라도, 교사가 원할 때 활성화된 문항들만으로 즉시 **퀴즈 챌린지 시작** 가능.

### 2.4 2단계: 퀴즈 챌린지 (교사 주도 동시 진행)
- **진행 상태 머신 (State Machine)**
  ```
  AUTHORING (문항 출제)
     ↓ [교사: 퀴즈 챌린지 시작]
  CHALLENGE_READY (대기 / 참여자 확인)
     ↓ [교사: 시작 / 다음 문항]
  QUESTION_ACTIVE (문항 출제 & 타이머 카운트다운)
     ↓ [타이머 종료 또는 전원 제출 또는 교사 수동 마감]
  QUESTION_RESULT (정답 공개, 출제자 표시, 응답 분포 차트)
     ↓ [교사: 순위 보기 / 다음 문항]
  LEADERBOARD (중간 순위 TOP 5~10 표시)
     ↓ [마지막 문항 완료 OR 교사 '중도 종료 및 순위 발표']
  FINISHED (최종 시상대 포디움 & 전체 순위 발표)
  ```
- **문항 출제 순서 배치 (균등 배분 + 교사 수동 조정)**
  - **기본 알고리즘 — 출제자 균등 배분 셔플(라운드 로빈)**: 모든 학생의 문항이 1개씩 먼저 골고루 출제된 뒤 2번째, 3번째 문항이 이어지도록 셔플합니다. 중도 종료 시에도 특정 학생 문항에 치우치지 않아 공평하며, 같은 학생의 문항이 연속 등장하는 것을 방지합니다.
  - **교사 수동 미세 조정**: 퀴즈 챌린지 시작 전 검수/대기 화면에서 교사가 드래그 또는 위/아래 화살표 버튼으로 문항 순서를 직접 조정하거나 **'균등 셔플 다시 하기'** 버튼으로 재정렬할 수 있습니다.
- **출제자 표시 및 풀이 규칙**
  - **출제자 상시 표시**: 문항 풀이 시작(`QUESTION_ACTIVE`) 순간부터 교사 공유 화면과 학생 태블릿 상단에 출제자 이름(예: `출제: 홍길동` / 교사 추가 문항은 `출제: 선생님`)을 함께 표시하여 즉각적인 흥미와 몰입감을 유도합니다.
  - 본인이 출제한 문항도 모든 학생이 동일하게 풀이합니다.
  - 교사 공유 화면과 학생 태블릿 모두에 질문과 보기가 표시되어 교실 뒷자리에서도 선명하게 풀이 가능합니다.
- **점수 산정 공식 (속도 + 스트릭 보너스)**
  - 기본 정답 점수: `1,000점`
  - 속도 보너스: 최대 `500점` — $\text{round}\left(500 \times \frac{\text{남은 시간}}{\text{제한 시간}}\right)$
  - 연속 정답(스트릭) 보너스: 2연속 `+100점`, 3연속 `+200점`, 4연속 이상 `+300점`
  - 오답/미제출: `0점` (스트릭 초기화)
- **중도 종료 및 즉시 순위 발표**
  - 수업 시간 종료 등으로 교사가 언제든 **'여기서 종료하고 순위 발표'** 버튼 클릭 가능.
  - 클릭 즉시 해당 시점까지의 누적 점수를 기준으로 최종 시상대(1·2·3위 포디움 애니메이션) 및 전체 순위 출력.
- **사운드 & 연출 (교사 PC 기준)**
  - Web Audio API 또는 경량 효과음 에셋 활용(문항 시작, 카운트다운 5초, 정답 공개, 순위 발표 팡파레, 경쾌한 대기/풀이 BGM).
  - 교사 화면 상단에 **음소거/볼륨 토글** 상시 배치(학생 태블릿은 교실 소음 방지를 위해 기본 무음).

### 2.5 사후 관리 및 데이터 내보내기
- **결과 리포트 화면**
  - 최종 순위표(학번, 성명, 총점, 정답 수, 정답률, 평균 응답 시간).
  - 문항별 통계(출제자, 유형, 정답률, 오답 분포).
- **파일 내보내기**
  - **CSV (UTF-8 BOM)** 및 **Excel (`.xlsx`)** 다운로드 지원:
    - 시트 1: 학생 순위 및 성적표
    - 시트 2: 학생별 출제 문항 목록 (수행평가·수업 기록 활용)

---

## 3. 시스템 아키텍처 및 기술 스택

Synology NAS **DS220+** (Intel Celeron J4025 2코어, 저전력/제한된 RAM) 환경에서 30~40대 태블릿이 동시 접속해도 지연 없이 안정적으로 동작하도록 **단일 경량 Docker 컨테이너** 구조로 설계합니다.

```mermaid
flowchart LR
    Teacher["교사 PC 브라우저\n(관리자 / 화면 공유)"] <-->|"HTTP + Socket.IO"| Server
    Students["학생 태블릿 (30~40대)\n(터치 UI)"] <-->|"HTTP + Socket.IO"| Server
    subgraph Docker["Synology NAS DS220+ (Docker :8098)"]
        Server["Node.js + Express + Socket.IO\n(정적 React 빌드 서빙 + API + 실시간 동기화)"]
        DB[("SQLite (WAL 모드)\n/app/data/quizneo.db")]
        Server <--> DB
    end
```

### 기술 스택 선정

| 계층 | 기술 | 선정 이유 |
| :--- | :--- | :--- |
| **런타임 / 언어** | Node.js 24 LTS + TypeScript | 프론트·백엔드 타입 공유(문항 스키마, 소켓 이벤트), 내장 `node:sqlite` 지원, 낮은 메모리 점유 |
| **프론트엔드** | React 18 + Vite + Tailwind CSS v4 | 빠른 렌더링, 태블릿 반응형·터치 UI 제작에 최적 |
| **상태 / 애니메이션** | React Hooks + Tailwind Transitions + canvas-confetti | 외부 상태 라이브러리 오버헤드 없이 경량 실시간 상태 동기화 및 포디움 연출 |
| **백엔드 / 실시간** | Express + Socket.IO | 룸(Room) 기반 세션 브로드캐스트, 자동 재연결, 타이머 동기화 |
| **데이터베이스** | SQLite (`node:sqlite` 내장 모듈, WAL 모드) | 별도 DB 컨테이너·네이티브 컴파일 불필요, 파일 1개로 NAS 볼륨 백업 간편, 동시 읽기/쓰기 고속 처리 |
| **부가 라이브러리** | `qrcode` (QR 생성), `xlsx` (엑셀 내보내기), `zod` (입력 검증) | 경량·검증된 표준 라이브러리 |
| **배포** | Multi-stage Dockerfile + `docker-compose.yml` | 최종 이미지 크기 최소화, 내부 포트 `8098` 바인딩 |

---

## 4. 데이터베이스 스키마 설계 (SQLite)

```mermaid
erDiagram
    sessions ||--o{ participants : has
    sessions ||--o{ questions : contains
    participants ||--o{ questions : authors
    participants ||--o{ answers : submits
    questions ||--o{ answers : receives

    sessions {
        text id PK
        text title
        boolean is_active
        text status
        int target_question_count
        text settings_json
        int current_question_index
        text created_at
        text updated_at
    }

    participants {
        text id PK
        text session_id FK
        text student_number
        text student_name
        int total_score
        int current_streak
        boolean is_connected
        text joined_at
    }

    questions {
        text id PK
        text session_id FK
        text author_participant_id FK
        text type
        text prompt
        text payload_json
        boolean is_included
        int order_index
        int time_limit_sec
        text created_at
    }

    answers {
        text id PK
        text session_id FK
        text question_id FK
        text participant_id FK
        text submitted_json
        boolean is_correct
        int score_earned
        int response_time_ms
        text created_at
    }
```

### 문항 `payload_json` 구조 (유형별)
- **`MULTIPLE_CHOICE`**: `{ choices: [string, string, string, string], correctIndex: 0|1|2|3 }`
- **`OX`**: `{ correctAnswer: "O" | "X" }`
- **`INITIAL_SHORT`**: `{ answer: string, acceptedAnswers: string[], initialHint: string }`
- **`MATCHING`**: `{ pairs: Array<{ left: string, right: string }> }` *(3~4쌍)*
- **`ORDERING`**: `{ items: string[] }` *(올바른 순서대로 저장, 출제 시 셔플된 인덱스 전송)*

> **보안 포인트**: `QUESTION_ACTIVE` 단계에서 학생 클라이언트로 문항을 브로드캐스트할 때는 반드시 `payload_json`에서 정답 필드를 제거(Sanitize)하여 전송함으로써, 브라우저 개발자 도구 등을 통한 부정행위를 원천 차단합니다.

---

## 5. 실시간 통신(Socket.IO) 및 API 설계

### 주요 REST API
- **관리자 인증**: `POST /api/admin/login`, `POST /api/admin/logout`, `GET /api/admin/me`
- **세션 관리**: `GET/POST /api/admin/sessions`, `PATCH/DELETE /api/admin/sessions/:id`, `POST /api/admin/sessions/:id/duplicate`
- **문항 검수**: `GET /api/admin/sessions/:id/questions`, `PATCH/DELETE /api/admin/questions/:id`, `POST /api/admin/sessions/:id/questions`, `PUT /api/admin/sessions/:id/questions/order` (균등 셔플 재실행 및 교사 수동 순서 저장)
- **결과/내보내기**: `GET /api/admin/sessions/:id/report`, `GET /api/admin/sessions/:id/export?format=xlsx|csv`
- **학생 공개 API**: `GET /api/public/sessions` (ON 상태 세션 목록), `POST /api/public/sessions/:id/join` (학번+성명 입장/복구)

### 주요 Socket.IO 이벤트
- **룸 구조**: `session:{sessionId}` (전체), `admin:{sessionId}` (교사 전용 — 정답 및 상세 현황 수신)
- **학생 → 서버**:
  - `student:join` (세션 입장 및 현재 상태 동기화)
  - `student:submit_question` (문항 제출)
  - `student:submit_answer` (퀴즈 챌린지 답안 제출)
- **교사 → 서버**:
  - `admin:join_session`
  - `admin:start_challenge` (문항 출제 종료 → 퀴즈 챌린지 진입)
  - `admin:next_question` (다음 문항 시작 및 서버 타이머 구동)
  - `admin:close_question` (현재 문항 조기 마감)
  - `admin:show_leaderboard` (중간 순위 표시)
  - `admin:finish_challenge` (중도 종료 또는 최종 순위 발표)
- **서버 → 클라이언트**:
  - `session:state_sync` (재접속 시 현재 화면·타이머·점수 완벽 복구)
  - `admin:authoring_update` (학생 접속/문항 제출 실시간 갱신)
  - `challenge:question_start` (정답 제거된 문항 + 출제자명 `authorName` + 서버 기준 마감 시각 `endsAt`)
  - `challenge:submission_count` (실시간 제출 인원 카운트)
  - `challenge:question_result` (정답, 응답 분포, 개인별 획득 점수)
  - `challenge:leaderboard` (중간/최종 순위표)

---

## 6. Synology NAS DS220+ 배포 구성

### `docker-compose.yml` 구성(안)
```yaml
services:
  quizneo:
    build: .
    container_name: quizneo
    restart: unless-stopped
    ports:
      - "8098:8098"
    environment:
      - PORT=8098
      - NODE_ENV=production
      - ADMIN_PASSWORD=changeme1234
      - SESSION_SECRET=replace-with-random-secret-string
      - DB_PATH=/app/data/quizneo.db
    volumes:
      - ./data:/app/data
```
- **포트**: 컨테이너 내부 `8098`, 호스트 매핑 `8098:8098` (시놀로지 역방향 프록시로 HTTPS 연결 시 WebSocket 업그레이드 헤더 설정 가이드 포함).
- **데이터 영속성**: `/volume1/docker/quizneo/data` 마운트로 컨테이너 업데이트 시에도 모든 세션·문항·기록 보존.

---

## 7. 단계별 개발 로드맵

| 단계 | 주요 작업 내용 | 산출물 / 검증 기준 |
| :--- | :--- | :--- |
| **Phase 1: 기반 구축** | 프로젝트 모노레포(client/server/shared) 구성, SQLite 스키마·마이그레이션, 관리자 인증, Docker 빌드 환경 | `localhost:8098` 구동 및 관리자 로그인 동작 |
| **Phase 2: 세션 대시보드 & 입장** | 카드형 세션 CRUD, 검색/필터, ON/OFF 토글, QR코드 모달, 학생 활성 세션 목록 및 학번(4자리)+성명 입장/재접속 복구 | 세션 생성 → ON → 학생 입장 및 새로고침 복구 확인 |
| **Phase 3: 문항 출제 (5종) & 검수** | 5종 문항 작성 폼(초성 자동 추출 포함), 태블릿 터치 UI, 교사 실시간 제출 현황판, 문항 수정/제외, 화면 공유(정답 가리기) 모드 | 5종 문항 출제 및 교사 실시간 검수/편집 동작 |
| **Phase 4: 실시간 퀴즈 챌린지** | Socket.IO 게임 상태 머신, 5종 문항 터치 풀이 UI, 서버 타이머, 속도·스트릭 점수 계산, 정답 분포·중간 순위, 중도 종료 및 포디움 발표, 사운드 ON/OFF | 다중 클라이언트 동시 풀이, 중도 종료, 재접속 동기화 검증 |
| **Phase 5: 사후 관리 & NAS 배포** | 결과 리포트, CSV/Excel 내보내기, 세션 복제, DS220+용 Multi-stage Dockerfile 최적화 및 배포 가이드 작성 | Docker 빌드·기동 테스트, 타입체크·프로덕션 빌드 통과 |

---

## 8. 프로젝트 디렉터리 구조(안)

```text
quizneo/
├── shared/                 # 프론트·백엔드 공용 TypeScript 타입, 문항 검증(Zod), 초성 추출 유틸
├── server/                 # Express + Socket.IO + SQLite(node:sqlite)
│   ├── src/
│   │   ├── db/             # 스키마 및 Repository
│   │   ├── routes/         # REST API (admin, public, export)
│   │   ├── socket/         # 퀴즈 챌린지 상태 머신 및 실시간 핸들러
│   │   └── utils/          # 채점기, 정답 Sanitizer, 세션 쿠키
├── client/                 # React + Vite + Tailwind CSS
│   ├── src/
│   │   ├── pages/
│   │   │   ├── admin/      # 로그인, 대시보드, 세션 관리/검수, 챌린지 진행, 결과 리포트
│   │   │   └── student/    # 세션 선택/입장, 문항 출제, 챌린지 풀이, 최종 순위
│   │   ├── components/     # 5종 문항 출제/풀이 컴포넌트, 포디움, QR 모달, 사운드 컨트롤
│   │   └── stores/         # Zustand 스토어 & Socket 클라이언트
├── Dockerfile
├── docker-compose.yml
└── DEVELOPMENT_PLAN.md
```
