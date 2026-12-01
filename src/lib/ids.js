let counter = 0;

export function resetIdCounter(value = 0) {
  counter = value;
}

export function nextId(prefix) {
  counter += 1;
  return `${prefix}_${Date.now().toString(36)}_${counter}`;
}

export function fieldId() {
  return nextId('f');
}

export function conditionId() {
  return nextId('c');
}

export function leafId() {
  return nextId('r');
}

export function branchId() {
  return nextId('b');
}
