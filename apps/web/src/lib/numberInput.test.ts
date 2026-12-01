import { describe, expect, it } from 'vitest';
import { parseIntegerInput } from './numberInput';

describe('parseIntegerInput', () => {
  it('空输入返回 null，交给表单提交时提示', () => {
    expect(parseIntegerInput('')).toBeNull();
    expect(parseIntegerInput('   ')).toBeNull();
  });

  it('接受整数字符串并容忍首尾空格/前导零', () => {
    expect(parseIntegerInput('0')).toBe(0);
    expect(parseIntegerInput('05')).toBe(5);
    expect(parseIntegerInput(' -2 ')).toBe(-2);
  });

  it('拒绝小数、非数字与不安全的超大整数', () => {
    expect(parseIntegerInput('1.5')).toBeNull();
    expect(parseIntegerInput('abc')).toBeNull();
    expect(parseIntegerInput('1e2')).toBeNull();
    expect(parseIntegerInput('0x10')).toBeNull();
    expect(parseIntegerInput('0b10')).toBeNull();
    expect(parseIntegerInput('9007199254740993')).toBeNull();
  });
});
