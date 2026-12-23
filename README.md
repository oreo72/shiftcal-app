# 근무달력 앱 (iOS · Android)

Claude 아티팩트 '근무 달력'을 Capacitor로 감싼 앱이에요. 화면은 원래 HTML/CSS 그대로이고, 데이터는 폰 안에만 저장돼요.

## 아티팩트에서 바뀐 점
| 아티팩트 | 앱 |
|---|---|
| Claude 계정에 저장·기기 간 동기화 | 폰 안에만 저장 (iOS UserDefaults / Android SharedPreferences, 기기 백업에 포함) |
| 구글 캘린더로 보내기 (Claude 커넥터) | 이번 달을 .ics 파일로 내보내 공유 시트로 캘린더에 추가 |
| — | 설정 > 백업 파일 만들기 / 불러오기 (JSON) |
| 기본 데이터에 개인 일정 | 빈 상태로 시작, 첫 실행 때 설정 화면이 열림 |
| Google Fonts 온라인 로드 | 폰트를 앱에 포함 (오프라인 동작) |
| — | Android 뒤로 가기 = 시트 닫기, 자정이 지나면 '오늘' 갱신 |

## 폴더
- `src/` 앱 화면 (index.html, app.js, holidays.js)
- `www/` 빌드 결과 (자동 생성, 커밋하지 않음)
- `android/`, `ios/` 네이티브 프로젝트
- `assets/` 아이콘·시작 화면 원본 → `npm run assets`로 크기별 생성
- `store/` 스크린샷, 스토어 문구 · `docs/privacy.html` 개인정보처리방침

## 명령
```
npm install
npm run build      # src → www
npm run sync       # build + 네이티브 프로젝트에 복사
npm run android    # Android Studio 열기
npm run ios        # Xcode 열기 (Mac)
```
Capacitor CLI는 Node 24 이상이 필요해서 `node@24`를 devDependency로 넣어 뒀어요. npm 스크립트로 실행하면 자동으로 그걸 써요.

GitHub에 올리면 `.github/workflows/build.yml`이 Android 테스트용 APK를 자동으로 만들어요. iOS 빌드 확인은 Actions > build > Run workflow로 직접 돌리거나 v로 시작하는 태그를 올릴 때만 돌아요. `pages.yml`은 웹앱을 GitHub Pages에 배포해요.

---

# 출시 단계

## 0. 먼저 정할 것 (출시 후에는 못 바꿈)
- **앱 ID**: 지금 `kr.shiftcal.app`. 바꾸려면 첫 업로드 전에 `capacitor.config.json`, `android/app/build.gradle`(namespace·applicationId), Xcode의 Bundle Identifier를 함께 바꾸세요. Android는 `android/app/src/main/java/kr/shiftcal/app/` 폴더 경로도 바꿔야 해요.
- **문의 이메일**: `docs/privacy.html`의 `CONTACT_EMAIL`을 바꾸세요.

## 1. 개발자 계정
- **Apple Developer Program**: 연 99달러. developer.apple.com에서 개인으로 가입 (판매자명이 실명으로 표시됨). 승인까지 1~2일.
- **Google Play Console**: 한 번만 25달러. 신분 확인 필요.
  - 2023년 11월 이후 만든 **개인 계정**은 프로덕션 출시 전에 **비공개 테스트에 12명 이상이 14일 연속 참여**해야 해요. 가족·동료에게 미리 부탁해 두세요.

## 2. 개인정보처리방침 올리기
두 스토어 모두 URL이 필요해요. 가장 쉬운 방법: 이 저장소를 GitHub에 올리고 Settings > Pages에서 `main` 브랜치의 `/docs` 폴더를 켜면 `https://<아이디>.github.io/<저장소>/privacy.html`이 돼요.

## 3. Android → Google Play
1. 업로드 키 만들기 (한 번만, 파일과 비밀번호를 잃어버리지 마세요):
   ```
   keytool -genkeypair -v -keystore upload.jks -alias upload -keyalg RSA -keysize 2048 -validity 10000
   ```
2. `android/keystore.properties` 만들기 (git에 올라가지 않음):
   ```
   storeFile=/절대/경로/upload.jks
   storePassword=...
   keyAlias=upload
   keyPassword=...
   ```
3. `npm run sync` 후 `cd android && ./gradlew bundleRelease` → `android/app/build/outputs/bundle/release/app-release.aab`
   (또는 GitHub Secrets에 `ANDROID_KEYSTORE_BASE64`(`base64 -w0 upload.jks`), `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`를 넣으면 Actions가 AAB를 만들어요)
4. Play Console > 앱 만들기 → 기본 언어 한국어, 무료, 앱.
5. 앱 콘텐츠: 개인정보처리방침 URL, 광고 없음, 데이터 보안(수집 없음), 콘텐츠 등급 설문(전체이용가가 나와요), 타깃 연령(18세 이상 또는 13세 이상 — 어린이 대상 아님).
6. 스토어 등록정보: `store/listing.md` 문구, 아이콘 512×512(`assets/icon-only.png`를 줄여서), 그래픽 이미지 1024×500, 스크린샷 `store/screenshots/android-phone-*.png`.
7. 테스트 > 비공개 테스트 트랙에 AAB 업로드 → 테스터 12명 초대 → 14일 → 프로덕션 신청.

## 4. iOS → App Store (Mac 필요)
1. Mac에 Xcode 설치 → 이 저장소를 받아 `npm install && npm run ios`.
2. Xcode > App 타깃 > Signing & Capabilities에서 Team을 내 개발자 계정으로 선택.
3. App Store Connect > 앱 > 새로운 앱: 이름, 기본 언어 한국어, 번들 ID, SKU(아무 값).
4. Xcode에서 Any iOS Device 선택 → Product > Archive → Distribute App > App Store Connect.
5. TestFlight로 내 아이폰에 설치해 확인.
6. 앱 정보: 스크린샷 `store/screenshots/ios-6.9-*.png` (6.9인치), 설명·키워드, 개인정보처리방침 URL, 앱 개인정보 '데이터 수집 안 함', 연령 등급 설문(4+), 가격 무료.
7. 심사 메모에 `store/listing.md`의 영문 메모를 붙이고 제출. 보통 1~3일.

> 아이폰 전용으로 설정해 뒀어요 (아이패드 스크린샷 불필요). 아이패드에서도 아이폰 앱으로 실행은 돼요.
> 웹 화면을 감싼 앱은 애플 심사 4.2(최소 기능)로 거절될 수 있어요. 이 앱은 오프라인으로 돌고, 폰 저장·공유 시트·백업을 쓰니 대개 통과하지만, 거절되면 위젯이나 근무 알림 같은 네이티브 기능을 더하는 게 보통의 대응이에요.

## 5. 출시 뒤 유지보수
- **공휴일**: `src/holidays.js`에 2027년까지만 있어요. 매년 정부 발표 뒤 다음 해를 추가해 업데이트하세요.
- **업데이트할 때마다 버전 올리기**: `package.json` version, Android `versionCode`(+1)·`versionName`, Xcode의 Version·Build.
