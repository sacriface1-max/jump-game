# 식기 전에

왼쪽 위와 오른쪽 위로만 뛰면서, 막히지 않는 길을 골라 오르는 배달 퍼즐 게임.
폰과 PC 브라우저에서 실행되고, Capacitor로 안드로이드 앱을 만든다.
그림과 효과음은 전부 코드로 만든다.

## 실행

`index.html`을 더블클릭하면 바로 열린다. 폰에서 확인하려면:

```
npm start        # http://내PC주소:8080
npm test         # 게임 규칙 테스트
```

## 규칙

- ← 또는 A: 왼쪽 위, → 또는 D: 오른쪽 위. 버튼 밖을 눌러도 화면 절반으로 구분한다.
- 빈 곳으로 뛰면 떨어져서 끝난다.
- 길을 잘못 골라 막히면, 잘못 고른 갈림길로 돌아가고 음식 온도를 25% 잃는다.
- 배달지에 도착하면 온도가 가득 차고, 뜨거울수록 팁이 크다. 음식이 다 식으면 끝난다.
- 장치: 얼음(가던 쪽으로 한 층 더), 열쇠와 자물쇠, 빨강/파랑 스위치, 용수철(두 층 위로)
- 새 장치가 처음 나오는 구간은 첫 걸음을 떼기 전까지 시간이 멈춘다.
- 모은 팁으로 캐릭터를 채용한다. (성능 차이 없음)

구간은 만들 때마다 코드가 직접 풀어 보고, 반드시 풀리면서 갈림길이 충분한 것만 쓴다.

기록은 브라우저의 localStorage에만 저장된다. 기기 간 연동이나 온라인 순위는 없다.

## 고치고 싶을 때

| 바꿀 것 | 위치 |
| --- | --- |
| 난이도, 제한 시간, 장치 순서, 팁 | `js/core.js` 맨 위 `CONFIG` |
| 캐릭터·음식 그림, 채용 가격 | `js/sprites.js` |
| 하늘색, 구역 이름, 발판 색 | `js/render.js`의 `SKY`, `ZONES` |
| 효과음 | `js/audio.js` |
| 문구, 메뉴 | `index.html`, `js/main.js` |

## 안드로이드 앱

JDK 21과 Android SDK(API 36)가 필요하다.

```
npm install
npm run android:apk       # 시험용 android/app/build/outputs/apk/debug/app-debug.apk
npm run android:release   # 출시용 android/app/build/outputs/bundle/release/app-release.aab
```

출시용은 `android/keystore.properties`(storeFile, storePassword, keyAlias, keyPassword)가 있어야 서명된다.
키 파일과 이 설정 파일은 저장소에 올리지 않는다. 새 버전을 올릴 때마다 `android/app/build.gradle`의
`versionCode`를 1씩 올린다. 아이콘과 스토어 이미지는 `node scripts/make-images.js`로 다시 만든다.

## 라이선스 표기

글꼴 Galmuri11 Bold: Copyright Lee Minseo, SIL Open Font License 1.1 (`fonts/Galmuri-LICENSE.txt`)
