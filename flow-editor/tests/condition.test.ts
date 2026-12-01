import { describe, expect, it } from 'vitest'
import { evaluateCondition, extractVariables, validateCondition } from '../src/model/condition'

describe('condition parser', () => {
  it('evaluates comparisons and logical operators', () => {
    const variables = { temp: 200, deviation: 0.02, ready: true }
    expect(evaluateCondition('temp >= 180 and deviation <= 0.05', variables)).toBe(true)
    expect(evaluateCondition('temp < 180 or not ready', variables)).toBe(false)
    expect(evaluateCondition('(temp > 100 and deviation != 0.1) or ready', variables)).toBe(true)
  })

  it('accepts a single equals sign as equality', () => {
    expect(evaluateCondition('pressure = 12', { pressure: 12 })).toBe(true)
  })

  it('reports syntax errors without throwing from validator', () => {
    expect(validateCondition('temp >')).toContain('数字')
    expect(validateCondition('temp > 10 and')).toContain('条件不完整')
    expect(validateCondition('temp > 10')).toBeNull()
  })

  it('fails evaluation when a variable is missing', () => {
    expect(() => evaluateCondition('temp > 10', {})).toThrow('未赋值')
  })

  it('extracts variables from an expression', () => {
    expect(extractVariables('temp >= 180 and temp < 220 or ready')).toEqual([
      'ready',
      'temp'
    ])
  })
})
