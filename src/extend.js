// Object.assign은 get으로 적은 값을 그 순간의 값으로 굳힌다. 부를 때마다 새로 계산해야 하는 값이 있으면 이것을 쓴다.
export const extend = (target, more) => Object.defineProperties(target, Object.getOwnPropertyDescriptors(more));
