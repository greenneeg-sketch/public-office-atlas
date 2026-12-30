// 거리 곳곳에 세워 둔 탈것의 종류와 자리. 모형은 scripts/blender/rides.py, 움직임은 ride-motion.js, 타는 자세는 ride-pose.js가 맡는다.
// 탈것 기준으로 바닥이 y=0, 앞이 z+, 왼쪽이 x+다. parts는 따로 움직이는 관절의 자리로 블렌더와 같다.
// half·front·rear는 부딪히는 크기, top은 최고 속도, rush는 부스터, kmh는 계기에 보여 줄 부스터 없는 최고 시속.
// light는 나무와 의자에 막히는 가벼운 것, tips는 돌 때 기우는 것. hip은 앉은 사람의 엉덩이 관절, grip은 손잡이(왼쪽), feet는 발 디딜 데.
export const kinds = {
  bike: { name: '자전거', light: true, tips: true, half: .13, front: .42, rear: .42, tall: .8, top: 4.6, rush: 6.2, back: 1, push: 3.2, base: .53, bend: .62, kmh: 24,
    wheels: [['bike-wheel', 0, .165, -.265], ['bike-wheel', 0, .165, .265, 'bar']], radius: .165, bar: { joint: 'bike-bar', at: [0, .36, .204], tilt: .30 }, crank: { joint: 'bike-crank', at: [0, .150, -.035], arm: .062 },
    hip: [0, .462, -.135], lean: .30, grip: [.135, .561, .110], rest: .09, stand: .27, colors: [0x3f9c6b, 0xe9ebe6, 0xd6573a, 0x3b78b5] },
  kick: { name: '킥보드', light: true, tips: true, half: .11, front: .31, rear: .31, tall: .8, top: 4.2, rush: 5.6, back: 1, push: 3.4, base: .50, bend: .6, kmh: 25,
    wheels: [['kick-wheel', 0, .048, -.262], ['kick-wheel', 0, .048, .262, 'bar']], radius: .048, bar: { joint: 'kick-bar', at: [0, .075, .245], tilt: .18 },
    hip: [0, .476, -.050], lean: .07, grip: [.118, .590, .150], feet: [[.084, -.135], [.084, .035]], rest: .06, stand: .25, colors: [0x46b8a4, 0xf0a431, 0xe9ebe6] },
  scooter: { name: '스쿠터', light: true, tips: true, half: .15, front: .43, rear: .46, tall: .8, top: 6.2, rush: 8.6, back: 1.2, push: 4, base: .62, bend: .6, kmh: 60,
    wheels: [['scooter-wheel', 0, .105, -.300], ['scooter-wheel', 0, .105, .320, 'bar']], radius: .105, bar: { joint: 'scooter-bar', at: [0, .34, .222], tilt: .395 },
    hip: [0, .428, -.165], lean: .10, grip: [.142, .570, .100], feet: [[.180, .030], [.180, .045]], rest: .07, stand: .30, colors: [0x4a8fc7, 0xd6573a, 0xf0c23c] },
  moto: { name: '오토바이', tips: true, half: .17, front: .53, rear: .50, tall: .85, top: 8, rush: 13, back: 1.2, push: 5.2, base: .71, bend: .55, kmh: 110,
    wheels: [['moto-wheel', 0, .155, -.340], ['moto-wheel', 0, .155, .370, 'bar']], radius: .155, bar: { joint: 'moto-bar', at: [0, .46, .205], tilt: .45 },
    hip: [0, .446, -.125], lean: .26, grip: [.162, .596, .114], feet: [[.174, -.110], [.174, -.110]], rest: .10, stand: .32, colors: [0xb8322a, 0x2d3a46, 0x2f6fb0] },
  car: { name: '승용차', half: .29, front: .64, rear: .64, tall: .74, top: 7.2, rush: 11.5, back: 2.6, push: 4.6, base: .76, bend: .72, kmh: 100,
    wheels: [-1, 1].flatMap(side => [['car-wheel', side * .222, .108, -.385], ['car-wheel', side * .222, .108, .375, 'turn']]), radius: .108,
    steer: { joint: 'car-steer', at: [.13, .418, .205] }, door: { joint: 'car-door', at: [.285, 0, .245] },
    hip: [.13, .232, -.040], lean: -.12, wheel: { at: [.13, .418, .205], radius: .062, up: [0, .87, .5] }, feet: [[.142, .235], [.142, .200]], colors: [0xe9ebe6, 0x2f5d8c, 0x9c3b33, 0x4d5b62, 0x7d9a86] },
  taxi: { name: '택시', like: 'car', kmh: 100, colors: [0xe08a3c] }
};
kinds.taxi = { ...kinds.car, ...kinds.taxi, sign: 'taxi' };

// [종류, x, z, 바라보는 방향, 색 번호, 바닥 높이]. 높이는 실제 땅에서 재어 적었고 scripts/ride-motion.test.js가 겹침을 본다.
export const places = [
  // 본섬: 마포대로 주차 자리, 공원과 보신각, 청사 둘레, 바닷가 길
  ['car', .80, 5.60, 3.142, 2, .037], ['car', .80, 7.35, 3.142, 1, .037], ['taxi', 6, 14.5, 1.571, 0, -.02],
  ['bike', -4.0, 14.5, 0, 0, -.004], ['bike', -3.45, 14.5, .05, 1, -.004], ['bike', -2.9, 14.5, -.04, 2, -.004], ['kick', 2, 18, .3, 0, .043], ['kick', 0, 16, 1.4, 1, .041],
  ['scooter', 5.5, 7, 0, 0, .16], ['moto', -12.5, 8.5, .2, 0, -.02], ['scooter', -15.5, 8.5, 0, 1, -.02], ['kick', -10.5, 5, 0, 2, .279], ['car', -8, 16, 1.571, 4, -.009],
  ['car', 13, -3.5, 1.571, 0, -.017], ['car', -13.5, -3, 1.571, 3, -.02], ['bike', -16.5, -3.5, 0, 3, .045], ['car', -3, -9.5, 0, 0, -.02], ['kick', -7.5, -2, 1.571, 0, .003],
  ['moto', 15, -6, .3, 2, -.02], ['bike', 21, 5.6, .2, 0, -.02], ['moto', 16.5, 13.5, 0, 1, -.015], ['bike', 12, 21, 1.571, 1, -.006], ['bike', 12, 20.45, 1.6, 0, -.006], ['car', 20, 15, 0, 1, -.007], ['bike', 22, 11.5, 0, 2, -.02],
  // 세종섬
  ['car', -110.9, -135.9, .5, 0], ['bike', -109.4, -137.9, 0, 0], ['bike', -108.85, -137.9, .05, 3], ['kick', -114.4, -134.4, 1, 1], ['moto', -99.9, -147.2, 0, 0], ['scooter', -101.4, -149.2, .4, 2], ['bike', -98.1, -171, 0, 1],
  ['taxi', -123.2, -140.8, 0, 0], ['car', -104.9, -129.1, 1.571, 2], ['moto', -80.8, -118.9, .6, 2], ['bike', -83.3, -119.9, 0, 2], ['kick', -138.8, -173, 0, 0], ['car', -82.3, -136.8, 0, 3],
  // 과천섬
  ['car', 126.3, -149.6, 0, 1], ['moto', 125.3, -151.6, .3, 1], ['bike', 122.3, -152.1, 0, 0], ['scooter', 120.3, -150.1, .5, 0], ['taxi', 101.2, -131.2, .6, 0], ['bike', 103.2, -132.7, 0, 1], ['kick', 98.1, -143.7, 0, 1], ['car', 132.2, -157.5, 0, 4],
  // 서울섬
  ['taxi', 10, -231.8, 0, 0], ['bike', 5, -231.8, 0, 0], ['bike', 5.55, -231.8, -.05, 2], ['kick', 4, -229.8, .4, 0], ['scooter', 5.5, -226.7, 0, 1], ['moto', 15.8, -200.4, 0, 0], ['bike', 12.3, -196.4, 0, 1], ['car', 14.3, -198.4, 0, 0], ['car', -3.4, -227.5, 0, 3],
  // 하늘섬 광장
  ['kick', 81.5, -246.5, -.6, 0, 23], ['bike', 79, -247.5, -.6, 1, 23], ['scooter', 83, -250.5, -.6, 2, 23], ['moto', 77, -244.5, .9, 0, 23]
];
