// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import App from './App'

describe('offline audit workspace', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  afterEach(() => {
    cleanup()
  })

  it('renders the seeded workspace and inspection detail', () => {
    render(<App />)

    expect(
      screen.getByRole('heading', { name: '无障碍现场审查' }),
    ).toBeTruthy()
    expect(screen.getByText('场地区块与检查项')).toBeTruthy()
    expect(screen.getAllByText('坐便器抓杆与转移空间').length).toBeGreaterThan(0)
    expect(screen.getAllByText('离线工作模式').length).toBeGreaterThan(0)
  })

  it('opens the safe snapshot copy dialog with unchanged items selected', () => {
    render(<App />)

    fireEvent.click(screen.getByRole('button', { name: '从快照复制' }))

    expect(
      screen.getByRole('dialog', { name: '从历史快照复制' }),
    ).toBeTruthy()
    expect(screen.getByText('引用完整性保护')).toBeTruthy()
    expect(screen.getByText(/已选择 \d+ 项/)).toBeTruthy()
  })

  it('opens the snapshot save dialog', () => {
    render(<App />)

    fireEvent.click(screen.getByRole('button', { name: /保存快照/ }))

    expect(
      screen.getByRole('dialog', { name: '保存审查快照' }),
    ).toBeTruthy()
    expect(screen.getByText('新版本')).toBeTruthy()
  })
})
