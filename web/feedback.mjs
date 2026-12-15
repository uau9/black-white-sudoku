export function conflictLabel(violations) {
  const v = violations.find(item => item.code === 'duplicate') ?? violations[0];
  if (!v) return '';
  const unit = v.axis === 'row' ? '行' : '列', name = '第' + (v.line + 1) + unit;
  if (v.code === 'duplicate') return '第' + (v.otherLine + 1) + unit + '与' + name + '重复';
  return name + (v.code === 'triple' ? '有三颗同色棋子相连' : '的同色棋子超过一半');
}

export function briefReason(hint, size, digits) {
  const bit = 1 - hint.value;
  const other = digits ? String(bit) : bit ? '黑' : '白';
  const where = '第' + (hint.line + 1) + (hint.axis === 'column' ? '列' : '行');
  switch (hint.rule) {
    case 'no-triple': return '标出的两格都是' + other + '，再填' + other + '就会三连。';
    case 'balance': return where + '已有 ' + size / 2 + ' 个' + other + '，正好占一半。';
    case 'uniqueness': return hint.explanation;
    case 'line-consensus': return where + '有 ' + hint.candidateCount + ' 种合法填法，这一格都相同。';
    case 'contradiction': return '如果填' + other + '，推理 ' + hint.proof.steps.length + ' 步后会出现矛盾。';
  }
}
