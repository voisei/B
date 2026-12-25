// 천간·지지·오행·십성·12운성·신살 — 만세력 기본 표
export const STEMS = ['갑', '을', '병', '정', '무', '기', '경', '신', '임', '계'];
export const STEMS_HANJA = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸'];
export const BRANCHES = ['자', '축', '인', '묘', '진', '사', '오', '미', '신', '유', '술', '해'];
export const BRANCHES_HANJA = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];
export const ANIMALS = ['쥐', '소', '호랑이', '토끼', '용', '뱀', '말', '양', '원숭이', '닭', '개', '돼지'];

export const ELEMENTS = ['목', '화', '토', '금', '수'];
export const ELEMENTS_HANJA = ['木', '火', '土', '金', '水'];
export const STEM_ELEMENT = [0, 0, 1, 1, 2, 2, 3, 3, 4, 4];
export const BRANCH_ELEMENT = [4, 2, 0, 0, 2, 1, 1, 2, 3, 3, 2, 4];
// 양=0, 음=1. 지지의 음양은 지장간 본기를 따른다 (자=계수·음, 사=병화·양, 오=정화·음, 해=임수·양).
export const stemYin = (s) => s % 2;

// 지장간: [여기, 중기, 본기] (없으면 생략). 값은 천간 인덱스.
export const HIDDEN = [
  [8, 9],        // 자: 임 계
  [9, 7, 5],     // 축: 계 신 기
  [4, 2, 0],     // 인: 무 병 갑
  [0, 1],        // 묘: 갑 을
  [1, 9, 4],     // 진: 을 계 무
  [4, 6, 2],     // 사: 무 경 병
  [2, 5, 3],     // 오: 병 기 정
  [3, 1, 5],     // 미: 정 을 기
  [4, 8, 6],     // 신: 무 임 경
  [6, 7],        // 유: 경 신
  [7, 3, 4],     // 술: 신 정 무
  [4, 0, 8],     // 해: 무 갑 임
];
export const mainHidden = (b) => HIDDEN[b][HIDDEN[b].length - 1];
export const branchYin = (b) => stemYin(mainHidden(b));

export const mod = (n, m) => ((n % m) + m) % m;
export const ganzhiIndex = (stem, branch) => {
  for (let i = 0; i < 60; i++) if (i % 10 === stem && i % 12 === branch) return i;
  return -1;
};
export const ganzhiName = (i) => STEMS[i % 10] + BRANCHES[i % 12];
export const ganzhiHanja = (i) => STEMS_HANJA[i % 10] + BRANCHES_HANJA[i % 12];

// ── 십성 ─────────────────────────────────────────────
export const TEN_GODS = ['비견', '겁재', '식신', '상관', '편재', '정재', '편관', '정관', '편인', '정인'];
export const TEN_GOD_GROUPS = ['비겁', '식상', '재성', '관성', '인성'];
/** 일간(day) 기준으로 다른 천간(other)의 십성 인덱스 */
export function tenGod(day, other) {
  const de = STEM_ELEMENT[day];
  const oe = STEM_ELEMENT[other];
  const same = stemYin(day) === stemYin(other);
  const rel = mod(oe - de, 5); // 0 같은 오행, 1 내가 생, 2 내가 극, 3 나를 극, 4 나를 생
  return rel * 2 + (same ? 0 : 1);
}
export const tenGodOfBranch = (day, branch) => tenGod(day, mainHidden(branch));

// ── 12운성 ───────────────────────────────────────────
export const STAGES = ['장생', '목욕', '관대', '건록', '제왕', '쇠', '병', '사', '묘', '절', '태', '양'];
// 각 천간의 장생지 (양간 순행, 음간 역행)
const BIRTH_BRANCH = [11, 6, 2, 9, 2, 9, 5, 0, 8, 3];
export function stage(stem, branch) {
  const start = BIRTH_BRANCH[stem];
  return stemYin(stem) === 0 ? mod(branch - start, 12) : mod(start - branch, 12);
}

// ── 납음오행 ─────────────────────────────────────────
export const NAEUM = [
  '해중금', '노중화', '대림목', '노방토', '검봉금', '산두화', '간하수', '성두토', '백랍금', '양류목',
  '천중수', '옥상토', '벽력화', '송백목', '장류수', '사중금', '산하화', '평지목', '벽상토', '금박금',
  '복등화', '천하수', '대역토', '차천금', '상자목', '대계수', '사중토', '천상화', '석류목', '대해수',
];
export const naeum = (gz) => NAEUM[Math.floor(gz / 2)];

// ── 공망 ─────────────────────────────────────────────
/** 간지(0~59)가 속한 순(旬)의 공망 지지 두 개 */
export function gongmang(gz) {
  const head = gz - (gz % 10); // 순의 첫 간지
  const b = head % 12;
  return [mod(b + 10, 12), mod(b + 11, 12)];
}

// ── 합·충·형·파·해 ───────────────────────────────────
export const STEM_HAP = [[0, 5, 2], [1, 6, 3], [2, 7, 4], [3, 8, 0], [4, 9, 1]]; // [a,b,화(化)오행]
export const STEM_CHUNG = [[0, 6], [1, 7], [2, 8], [3, 9]];
export const BRANCH_YUKHAP = [[0, 1, 2], [2, 11, 0], [3, 10, 1], [4, 9, 3], [5, 8, 4], [6, 7, 1]];
export const BRANCH_SAMHAP = [[8, 0, 4, 4], [11, 3, 7, 0], [2, 6, 10, 1], [5, 9, 1, 3]]; // [생,왕,고,오행]
export const BRANCH_BANGHAP = [[2, 3, 4, 0], [5, 6, 7, 1], [8, 9, 10, 3], [11, 0, 1, 4]];
export const BRANCH_CHUNG = [[0, 6], [1, 7], [2, 8], [3, 9], [4, 10], [5, 11]];
export const BRANCH_HYEONG = [
  { set: [2, 5, 8], name: '인사신 삼형' },
  { set: [1, 10, 7], name: '축술미 삼형' },
  { set: [0, 3], name: '자묘 상형' },
];
export const BRANCH_SELF_HYEONG = [4, 6, 9, 11]; // 진진 오오 유유 해해 자형
export const BRANCH_PA = [[0, 9], [1, 4], [2, 11], [3, 6], [5, 8], [7, 10]];
export const BRANCH_HAE = [[0, 7], [1, 6], [2, 5], [3, 4], [8, 11], [9, 10]];
export const BRANCH_WONJIN = [[0, 7], [1, 6], [2, 9], [3, 8], [4, 11], [5, 10]];
export const BRANCH_GWIMUN = [[0, 9], [1, 6], [2, 7], [3, 8], [4, 11], [5, 10]];

// ── 신살 기준표 ──────────────────────────────────────
// 삼합 그룹(지지 % 4): 신자진=0, 사유축=1, 인오술=2, 해묘미=3 → 그룹의 첫 글자(생지)
const SAMHAP_START = { 0: 8, 1: 5, 2: 2, 3: 11 };
export const samhapStart = (branch) => SAMHAP_START[branch % 4];
/** 12신살: 삼합 생지에서 시작해 지살→년살(도화)→월살→망신→장성→반안→역마→육해→화개→겁살→재살→천살 */
export const TWELVE_SINSAL = ['지살', '년살', '월살', '망신살', '장성살', '반안살', '역마살', '육해살', '화개살', '겁살', '재살', '천살'];
export function twelveSinsal(baseBranch, target) {
  return mod(target - samhapStart(baseBranch), 12);
}

export const CHEONEUL = [[1, 7], [0, 8], [11, 9], [11, 9], [1, 7], [0, 8], [1, 7], [2, 6], [3, 5], [3, 5]]; // 천을귀인
export const MUNCHANG = [5, 6, 8, 9, 8, 9, 11, 0, 2, 3]; // 문창귀인
export const HAKDANG = [11, 6, 2, 9, 2, 9, 5, 0, 8, 3]; // 학당귀인(장생지)
export const YANGIN = [3, 4, 6, 7, 6, 7, 9, 10, 0, 1]; // 양인 (갑묘 을진 병오 정미 무오 기미 경유 신술 임자 계축)
export const GEONROK = [2, 3, 5, 6, 5, 6, 8, 9, 11, 0]; // 건록
export const HONGYEOM = [6, 6, 2, 7, 4, 4, 10, 9, 0, 8]; // 홍염
export const AMROK = [11, 10, 8, 7, 8, 7, 5, 4, 2, 1]; // 암록
export const GEUMYEO = [4, 5, 7, 8, 7, 8, 10, 11, 1, 2]; // 금여
// 월지 기준 천덕귀인: 값이 <10 이면 천간, 100+지지 이면 지지
export const CHEONDEOK = [105, 6, 3, 108, 8, 7, 111, 0, 9, 102, 2, 1]; // 자월부터
export const WOLDEOK = [8, 6, 2, 0, 8, 6, 2, 0, 8, 6, 2, 0]; // 자월부터: 임 경 병 갑 반복
export const GOEGANG = ['경진', '경술', '임진', '임술', '무술'];
export const BAEKHO = ['갑진', '을미', '병술', '정축', '무진', '임술', '계축'];
