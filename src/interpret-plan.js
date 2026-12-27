// 뉴스 스튜디오 대사의 영어·일본어 자막과, 앵커의 말 옆에 붙는 확인 자료. 화면과 떼어 두어 따로 시험한다.
// 앵커와 기자, 대사는 모두 지어낸 것이다. 번역은 실시간 기계 번역이 아니라 미리 적어 둔 것이다.
export const tongues = {
  '국회의사당을 홀로그램으로 띄웠습니다.': ['Here is the National Assembly as a hologram.', '国会議事堂をホログラムで映し出しました。'],
  '기둥 스물네 개가 지붕을 받치고 있고요,': ['Twenty-four columns hold up the roof,', '24本の柱が屋根を支えており、'],
  '둥근 지붕의 지름은 46미터입니다.': ['and the dome is 46 meters across.', 'ドームの直径は46メートルです。'],
  '바로잡습니다. 지름은 64미터입니다.': ['Correction: the dome is 64 meters across.', '訂正します。直径は64メートルです。'],
  '국회 앞 기자를 연결합니다.': ['Let’s go to our reporter at the Assembly.', '国会前の記者を呼んでみましょう。'],
  '네, 저는 국회 앞에 나와 있습니다.': ['Yes, I’m here in front of the National Assembly.', 'はい、私は国会前に来ています。'],
  '현장은 어떻게 취재하고 있습니까?': ['How are you covering the scene?', '現場はどのように取材していますか。'],
  '드론 세 대가 저희와 함께 찍고 있습니다.': ['Three drones are filming alongside us.', '3台のドローンが一緒に撮影しています。'],
  '새 소식이 들어오면 다시 전하겠습니다.': ['We’ll be back when there is more news.', '新しい情報が入り次第、またお伝えします。'],
  '한반도를 띄워 보겠습니다.': ['Let’s bring up the Korean Peninsula.', '朝鮮半島を映し出してみましょう。'],
  '서울의 날씨 자료를 기다리고 있습니다.': ['We are waiting for Seoul’s weather data.', 'ソウルの気象データを待っています。']
};
const skies = {
  맑음: ['clear', '晴れ'], '대체로 맑음': ['mostly clear', 'おおむね晴れ'], '구름 조금': ['partly cloudy', 'やや曇り'], 흐림: ['overcast', '曇り'], 안개: ['foggy', '霧'],
  이슬비: ['drizzle', '霧雨'], '어는 이슬비': ['freezing drizzle', '着氷性の霧雨'], '약한 비': ['light rain', '弱い雨'], 비: ['rain', '雨'], '강한 비': ['heavy rain', '強い雨'], '어는 비': ['freezing rain', '着氷性の雨'],
  '약한 눈': ['light snow', '弱い雪'], 눈: ['snow', '雪'], '강한 눈': ['heavy snow', '強い雪'], 싸락눈: ['snow grains', '霧雪'], 소나기: ['showers', 'にわか雨'], '강한 소나기': ['heavy showers', '激しいにわか雨'],
  소낙눈: ['snow showers', 'にわか雪'], '강한 소낙눈': ['heavy snow showers', '激しいにわか雪'], 천둥번개: ['thunderstorms', '雷雨'], '천둥번개와 우박': ['thunderstorms with hail', '雷雨とひょう']
};
// 한국어 한 줄의 [영어, 일본어]. 옮긴 말이 없으면 지어내지 않고 null을 준다.
export function interpret(text, info) {
  if (tongues[text]) return tongues[text];
  const sky = skies[info?.text], degrees = Math.round(info?.temperature);
  if (!sky || !Number.isFinite(degrees) || !text.startsWith('지금 서울은')) return null;
  return [`Seoul now: ${sky[0]}, ${degrees < 0 ? '−' : ''}${Math.abs(degrees)}°C.`, `現在のソウルは${sky[1]}、${degrees < 0 ? '氷点下' : ''}${Math.abs(degrees)}度です。`];
}

// 확인 자료: [시작, 길이, 앵커의 말, 판정, 자료, 출처]. 기둥과 지름은 아래 기사 본문에서 확인했다.
// 전북일보 https://www.jjan.kr/articleAmp/20110428394461 · YTN https://www.ytn.co.kr/_ln/0101_202004150923222606
export const checks = {
  building: [
    [6.8, 4, '기둥 스물네 개', 'ok', '앞뒤 8개씩, 양옆 4개씩 모두 24개', '전북일보 2011.4.28 · YTN 2020.4.15'],
    [11.6, 9.6, '지붕의 지름 46미터', 'fix', '지름은 64미터입니다', 'YTN 2020.4.15']
  ],
  link: [[13.6, 8, '드론 세 대가 함께 촬영', 'ok', '기자단마다 촬영 드론 3대', '이 지도의 취재 드론']],
  weather: [[6.2, 7, '지금 서울 날씨', 'live', '', 'Open-Meteo 기상 자료']]
};
const seek = 1.3;                                            // 자료를 찾는 시간
export function checkState({ name, left }, info) {
  const found = checks[name]?.find(([at, long]) => left >= at && left < at + long);
  if (!found) return null;
  const [at, , claim, verdict, truth, source] = found, waiting = left - at < seek;
  if (verdict !== 'live') return { claim, verdict: waiting ? 'seek' : verdict, truth, source };
  const known = info?.text && Number.isFinite(info.temperature);
  return { claim, verdict: waiting || !known ? 'seek' : 'ok', truth: known ? `${info.text}, ${Math.round(info.temperature)}도` : '', source };
}
