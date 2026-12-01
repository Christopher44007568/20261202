export type VariableValues = Record<string, number | boolean>

type TokenType =
  | 'ident'
  | 'number'
  | 'and'
  | 'or'
  | 'not'
  | 'compare'
  | 'lparen'
  | 'rparen'

interface Token {
  type: TokenType
  value: string
  position: number
}

type ConditionNode =
  | { type: 'and'; left: ConditionNode; right: ConditionNode }
  | { type: 'or'; left: ConditionNode; right: ConditionNode }
  | { type: 'not'; operand: ConditionNode }
  | { type: 'compare'; name: string; operator: string; value: number }
  | { type: 'test'; name: string }

const IDENT_PATTERN = /[A-Za-z_$][\w$]*/y

function tokenize(input: string): Token[] {
  const tokens: Token[] = []
  let index = 0
  while (index < input.length) {
    const char = input[index]
    if (/\s/.test(char)) {
      index += 1
      continue
    }
    if (char === '(') {
      tokens.push({ type: 'lparen', value: char, position: index })
      index += 1
      continue
    }
    if (char === ')') {
      tokens.push({ type: 'rparen', value: char, position: index })
      index += 1
      continue
    }
    if (input.startsWith('>=', index) || input.startsWith('<=', index)) {
      tokens.push({ type: 'compare', value: input.slice(index, index + 2), position: index })
      index += 2
      continue
    }
    if (input.startsWith('==', index) || input.startsWith('!=', index)) {
      tokens.push({ type: 'compare', value: input.slice(index, index + 2), position: index })
      index += 2
      continue
    }
    if (char === '>' || char === '<' || char === '=') {
      tokens.push({ type: 'compare', value: char === '=' ? '==' : char, position: index })
      index += 1
      continue
    }
    if (/[0-9]/.test(char) || (char === '.' && /[0-9]/.test(input[index + 1] ?? ''))) {
      let end = index + 1
      while (end < input.length && /[0-9.]/.test(input[end])) {
        end += 1
      }
      const raw = input.slice(index, end)
      if (Number.isNaN(Number(raw))) {
        throw new Error(`非法数字 "${raw}"（位置 ${index + 1}）`)
      }
      tokens.push({ type: 'number', value: raw, position: index })
      index = end
      continue
    }
    IDENT_PATTERN.lastIndex = index
    const match = IDENT_PATTERN.exec(input)
    if (match) {
      const word = match[0]
      const lower = word.toLowerCase()
      if (lower === 'and' || word === '&&') {
        tokens.push({ type: 'and', value: word, position: index })
      } else if (lower === 'or' || word === '||') {
        tokens.push({ type: 'or', value: word, position: index })
      } else if (lower === 'not' || word === '!') {
        tokens.push({ type: 'not', value: word, position: index })
      } else {
        tokens.push({ type: 'ident', value: word, position: index })
      }
      index += word.length
      continue
    }
    throw new Error(`无法识别的字符 "${char}"（位置 ${index + 1}）`)
  }
  return tokens
}

class Parser {
  private readonly tokens: Token[]
  private cursor = 0

  constructor(tokens: Token[]) {
    this.tokens = tokens
  }

  parse(): ConditionNode {
    if (this.tokens.length === 0) {
      throw new Error('条件不能为空')
    }
    const node = this.parseOr()
    if (this.cursor < this.tokens.length) {
      const token = this.tokens[this.cursor]
      throw new Error(`条件在位置 ${token.position + 1} 附近存在多余内容`)
    }
    return node
  }

  private parseOr(): ConditionNode {
    let node = this.parseAnd()
    while (this.peek()?.type === 'or') {
      this.cursor += 1
      node = { type: 'or', left: node, right: this.parseAnd() }
    }
    return node
  }

  private parseAnd(): ConditionNode {
    let node = this.parseNot()
    while (this.peek()?.type === 'and') {
      this.cursor += 1
      node = { type: 'and', left: node, right: this.parseNot() }
    }
    return node
  }

  private parseNot(): ConditionNode {
    if (this.peek()?.type === 'not') {
      this.cursor += 1
      return { type: 'not', operand: this.parseNot() }
    }
    return this.parsePrimary()
  }

  private parsePrimary(): ConditionNode {
    const token = this.peek()
    if (!token) {
      throw new Error('条件不完整，缺少表达式')
    }
    if (token.type === 'lparen') {
      this.cursor += 1
      const inner = this.parseOr()
      const closing = this.peek()
      if (!closing || closing.type !== 'rparen') {
        throw new Error('缺少右括号 ")"')
      }
      this.cursor += 1
      return inner
    }
    if (token.type !== 'ident') {
      throw new Error(`位置 ${token.position + 1} 应是变量名或括号`)
    }
    this.cursor += 1
    const next = this.peek()
    if (next && next.type === 'compare') {
      this.cursor += 1
      const numberToken = this.peek()
      if (!numberToken || numberToken.type !== 'number') {
        throw new Error(`运算符 "${next.value}" 后需要数字`)
      }
      this.cursor += 1
      return {
        type: 'compare',
        name: token.value,
        operator: next.value,
        value: Number(numberToken.value)
      }
    }
    return { type: 'test', name: token.value }
  }

  private peek(): Token | undefined {
    return this.tokens[this.cursor]
  }
}

export function parseCondition(expression: string): ConditionNode {
  return new Parser(tokenize(expression)).parse()
}

export function validateCondition(expression: string): string | null {
  try {
    parseCondition(expression)
    return null
  } catch (error) {
    return error instanceof Error ? error.message : '条件表达式无效'
  }
}

export function evaluateCondition(expression: string, variables: VariableValues): boolean {
  const node = parseCondition(expression)
  const evaluate = (current: ConditionNode): boolean => {
    switch (current.type) {
      case 'and':
        return evaluate(current.left) && evaluate(current.right)
      case 'or':
        return evaluate(current.left) || evaluate(current.right)
      case 'not':
        return !evaluate(current.operand)
      case 'test':
        return truthy(readVariable(current.name, variables))
      case 'compare': {
        const actual = readVariable(current.name, variables)
        if (typeof actual !== 'number') {
          throw new Error(`变量 "${current.name}" 不是数字，无法比较`)
        }
        switch (current.operator) {
          case '>':
            return actual > current.value
          case '<':
            return actual < current.value
          case '>=':
            return actual >= current.value
          case '<=':
            return actual <= current.value
          case '==':
            return actual === current.value
          case '!=':
            return actual !== current.value
          default:
            throw new Error(`不支持的运算符 "${current.operator}"`)
        }
      }
    }
  }
  return evaluate(node)
}

function readVariable(name: string, variables: VariableValues): number | boolean {
  if (!(name in variables)) {
    throw new Error(`变量 "${name}" 未赋值`)
  }
  return variables[name]
}

function truthy(value: number | boolean): boolean {
  return typeof value === 'boolean' ? value : value !== 0
}

export function extractVariables(expression: string): string[] {
  const names = new Set<string>()
  const visit = (node: ConditionNode): void => {
    if (node.type === 'and' || node.type === 'or') {
      visit(node.left)
      visit(node.right)
    } else if (node.type === 'not') {
      visit(node.operand)
    } else {
      names.add(node.name)
    }
  }
  visit(parseCondition(expression))
  return [...names].sort()
}
