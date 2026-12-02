# QuizNeo

학생들이 직접 문항을 출제(1단계)하고, 모아진 문항으로 교실 전체가 실시간 **퀴즈 챌린지**(2단계)를 진행하는 수업용 인터랙티브 퀴즈 웹 애플리케이션입니다.

## 주요 기능
- **교사 관리자 대시보드** (`/admin`): 환경변수 기반 비밀번호 로그인(브루트포스 방어), 카드형 세션 관리, 세션명 검색, ON/OFF 토글, QR코드 접속 안내, 세션 내부 설정(유형별·개별 문항 제한시간), 화면 공유(정답 가리기) 모드, 사운드 ON/OFF
- **1단계 문항 출제 (확장 5종)**: 4지선다, OX 퀴즈, 초성 힌트 주관식(초성 자동 추출), 짝맞추기 연결, 순서 배열 — 태블릿 터치 최적화
- **실시간 문항 검수 & 배치**: 문항 미리보기, 오타/정답 수정, 포함/제외 토글, **출제자 균등 배분 셔플(라운드 로빈)** + 교사 수동 순서 조정
- **2단계 퀴즈 챌린지**: 교사 주도 동시 진행, 출제자 상시 표시, 유형별 제한시간, 속도·스트릭 보너스 점수, 중도 종료 및 즉시 포디움 순위 발표
- **사후 관리**: 문항별 정답률 리포트, CSV/Excel(`.xlsx`) 내보내기, 세션 복제(문항 재사용)

## 로컬 실행 방법
```bash
npm install
npm run build
npm start
```
- 학생 메인: `http://localhost:8098`
- 교사 관리자: `http://localhost:8098/admin` (기본 비밀번호: `quizneo1234`, `.env`의 `ADMIN_PASSWORD`로 변경)

## Synology NAS DS220+ 자동 배포 가이드 (GitHub Actions + Watchtower)
1. 로컬에서 `main` 브랜치로 `git push`하면 GitHub Actions(`.github/workflows/docker-publish.yml`)가 `ghcr.io/lovenfor-dotcom/quiz:latest` 이미지를 자동 빌드합니다.
2. *(최초 1회 — Private 저장소일 경우)* NAS SSH에서 `read:packages` 권한의 GitHub PAT로 로그인:
   ```bash
   sudo docker login ghcr.io -u lovenfor-dotcom -p <GITHUB_PAT>
   ```
3. NAS 폴더(예: `/volume1/docker/quizneo`)에 `docker-compose.yml`과 `.env`(`.env.example`을 복사해 `ADMIN_PASSWORD`, `SESSION_SECRET` 변경) 파일을 배치하고 Container Manager에서 실행합니다.
   - `com.centurylinklabs.watchtower.enable=true` 라벨이 적용되어 있어, 실행 중인 Watchtower가 새 이미지를 감지하면 자동으로 교체합니다.
4. 내부 포트 **8098**로 서비스 기동 (`http://<NAS_IP>:8098`)
5. *(HTTPS 역방향 프록시 사용 시)* 제어판 → 로그인 포털 → 고급 → 역방향 프록시 → **사용자 지정 헤더 → 생성 → WebSocket** 추가 필수
