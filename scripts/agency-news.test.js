import test from 'node:test';
import assert from 'node:assert/strict';
import { agencyChangesIn, detectAgencyChanges, renderAgencies } from '../src/agency-news.js';

const read = title => agencyChangesIn(title).map(c => `${c.name} ${c.kind}`);
// 2025~2026년에 실제로 나온 기사 제목이다.
test('확정된 신설·출범·폐지만 읽는다', () => {
  for (const [title, ...expected] of [
    ['재정경제부 공식 출범…"올해를 한국 경제 대도약 원년으로"', '재정경제부 new'],
    ['검찰청 폐지, 공소청·중수청 10월 2일 출범', '검찰청 gone', '공소청 new', '중수청 new'],
    ['통계청, 국가데이터처 승격 첫날부터 ‘이용 불가’ 망신…화재 여파', '국가데이터처 new'],
    ['성평등부 출범 새 현판식...원민경 장관 “차별 없이 동등한 기회”', '성평등부 new'],
    ['기후에너지부 출범 본회의 통과…이재명 정부 ‘기후대응’ 시험대로', '기후에너지부 new']
  ]) assert.deepEqual(read(title), expected, title);
  for (const title of ['통일부·재외동포청 통합 ‘한민족부’ 구상 논란 확산', '재외동포청, 통일부로 통합?... ‘한민족부’ 신설 추진', "[단독] '교정청 신설 다시 수면 위로'…법무부 조직 개편 법안 발의",
    '기획예산처 출범 1년…박홍근 “국민이 체감할 성과로 답해야”', '제주지방공소청 출범…중수청은 광주에', '김해시의회, 고용노동지청 신설 촉구', '국제처 출범식 개최 - 서울대 소식', '기본소득당 5기 지도부 출범',
    '기획예산처 출범 한 달 앞으로…초대 장관 하마평', '국조실, 청년정책 전담부처 신설·청년영향평가 도입 검토', '교정행정 대전환 국회 토론회…“교정청 신설 더 미룰 수 없다”', '법무부, 교정청 신설 관련 교정공무원 현장 의견 수렴', '광주중수청·광주공소청 오늘 공식 출범', '중대범죄수사청 출범에 따른 자본시장 불공정거래 수사체계 변화']) assert.deepEqual(read(title), [], title);
});

const art = (title, outlet) => ({ title: `${title} - ${outlet}`, link: `https://x/${outlet}`, date: new Date('2026-10-02T03:00:00Z') });
const catalog = { organizations: [{ id: 'justice', name: '법무부' }, { id: 'pps', name: '공소청' }, { id: 'old', name: '검찰청' }], offices: [{ id: 'a', organizationId: 'old', title: '검찰총장' }, { id: 'd', organizationId: 'justice', title: '교정청장' }] };

test('사이트에 없는 새 기관과 아직 남아 있는 폐지 기관만 매체 두 곳이 보도하면 알린다', () => {
  const news = ['KBS', '연합뉴스'].map(o => art('검찰청 폐지, 공소청·중수청 10월 2일 출범', o));
  const found = detectAgencyChanges(news, catalog);
  assert.deepEqual(found.map(f => [f.name, f.kind, f.offices]), [['검찰청', 'gone', ['검찰총장']], ['중수청', 'new', []]]);
  assert.deepEqual(detectAgencyChanges(news.slice(0, 1), catalog), []);
  const both = ['KBS', '연합뉴스'].flatMap(o => [art('중수청 오늘 공식 출범', o), art('중대범죄수사청 공식 출범', o)]);
  assert.deepEqual(detectAgencyChanges(both, catalog).map(f => f.name), ['중대범죄수사청'], '줄인 이름은 한 번만 알린다');
  const report = renderAgencies(found);
  assert.match(report.issue, /중수청.*사이트에 없음/);
  assert.match(report.issue, /검찰청.*검찰총장/);
  assert.match(report.issue, /agency-changes:[0-9a-f]{16}/);
  catalog.organizations = [{ id: 'x', name: '중대범죄수사청', aliases: ['중수청'] }, { id: 'pps', name: '공소청' }];
  assert.deepEqual(detectAgencyChanges(news, catalog), [], '사이트를 고치면 더 알리지 않는다');
  assert.equal(renderAgencies([]).issue, null);
});
