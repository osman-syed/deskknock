import { describe, it, expect } from 'vitest'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, statSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { ensureAutostart, autostartState, setAutostart } from '../../src/main/autostart'

describe('autostart', () => {
  it('does not create a new per-user entry (the system-wide /etc/xdg one covers it)', () => {
    const home = mkdtempSync(join(tmpdir(), 'dk-home-'))
    ensureAutostart(home, '/opt/DeskKnock/deskknock')
    expect(existsSync(join(home, '.config', 'autostart', 'deskknock.desktop'))).toBe(false)
  })

  const OLD = '[Desktop Entry]\nType=Application\nName=DeskKnock\nComment=x\nExec=/opt/DeskKnock/deskknock\nTerminal=false\n'
  const writeExisting = (home: string, text: string) => {
    const dir = join(home, '.config', 'autostart')
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, 'deskknock.desktop'), text)
    return join(dir, 'deskknock.desktop')
  }

  it('upgrades an older DeskKnock entry that lacks --hidden', () => {
    const home = mkdtempSync(join(tmpdir(), 'dk-home-'))
    const file = writeExisting(home, OLD + 'X-GNOME-Autostart-enabled=true\n')
    ensureAutostart(home, '/opt/DeskKnock/deskknock')
    const text = readFileSync(file, 'utf8')
    expect(text).toContain('[Desktop Entry]')
    expect(text).toContain('Name=DeskKnock')
    expect(text).toContain('Exec=/opt/DeskKnock/deskknock --hidden')
    expect(text).toContain('X-GNOME-Autostart-enabled=true')
  })

  it('quotes execPath containing spaces when upgrading', () => {
    const home = mkdtempSync(join(tmpdir(), 'dk-home-'))
    const file = writeExisting(home, OLD)
    ensureAutostart(home, '/opt/Desk Knock/deskknock')
    expect(readFileSync(file, 'utf8')).toContain('Exec="/opt/Desk Knock/deskknock" --hidden')
  })

  it('leaves an up-to-date entry untouched', () => {
    const home = mkdtempSync(join(tmpdir(), 'dk-home-'))
    const file = writeExisting(home, OLD + 'X-GNOME-Autostart-enabled=true\n')
    ensureAutostart(home, '/opt/DeskKnock/deskknock')
    utimesSync(file, 1000, 1000)
    const before = statSync(file).mtimeMs
    ensureAutostart(home, '/opt/DeskKnock/deskknock')
    expect(statSync(file).mtimeMs).toBe(before)
  })

  it('leaves a user-disabled entry alone', () => {
    const home = mkdtempSync(join(tmpdir(), 'dk-home-'))
    const text = OLD + 'X-GNOME-Autostart-enabled=false\n'
    const file = writeExisting(home, text)
    ensureAutostart(home, '/opt/DeskKnock/deskknock')
    expect(readFileSync(file, 'utf8')).toBe(text)
  })

  it('leaves a non-DeskKnock-written file alone', () => {
    const home = mkdtempSync(join(tmpdir(), 'dk-home-'))
    const text = '[Desktop Entry]\nType=Application\nName=My Knock\nExec=/usr/bin/foo\n'
    const file = writeExisting(home, text)
    ensureAutostart(home, '/opt/DeskKnock/deskknock')
    expect(readFileSync(file, 'utf8')).toBe(text)
  })

  describe('autostart switch', () => {
    const sys = () => {
      const d = mkdtempSync(join(tmpdir(), 'dk-sys-'))
      const f = join(d, 'deskknock.desktop')
      writeFileSync(f, '[Desktop Entry]\nName=DeskKnock\n')
      return f
    }
    const mine = (home: string) => join(home, '.config', 'autostart', 'deskknock.desktop')

    it('is unavailable without the system file', () => {
      const home = mkdtempSync(join(tmpdir(), 'dk-home-'))
      expect(autostartState(home, join(home, 'nope.desktop'))).toEqual({ available: false, enabled: false })
    })
    it('is available and enabled with a system file and no override', () => {
      const home = mkdtempSync(join(tmpdir(), 'dk-home-'))
      expect(autostartState(home, sys())).toEqual({ available: true, enabled: true })
    })
    it('setAutostart(false) writes the exact override and disables', () => {
      const home = mkdtempSync(join(tmpdir(), 'dk-home-'))
      const s = sys()
      setAutostart(home, false)
      expect(readFileSync(mine(home), 'utf8')).toBe('[Desktop Entry]\nType=Application\nName=DeskKnock\nHidden=true\n')
      expect(autostartState(home, s)).toEqual({ available: true, enabled: false })
    })
    it('setAutostart(true) removes our override', () => {
      const home = mkdtempSync(join(tmpdir(), 'dk-home-'))
      setAutostart(home, false)
      setAutostart(home, true)
      expect(existsSync(mine(home))).toBe(false)
      expect(autostartState(home, sys()).enabled).toBe(true)
    })
    it('setAutostart(true) leaves a foreign file alone', () => {
      const home = mkdtempSync(join(tmpdir(), 'dk-home-'))
      const f = writeExisting(home, '[Desktop Entry]\nName=Other\nHidden=true\n')
      setAutostart(home, true)
      expect(existsSync(f)).toBe(true)
    })
    it('a legacy DeskKnock file with X-GNOME-Autostart-enabled=false reads off, and setAutostart(true) removes it', () => {
      const home = mkdtempSync(join(tmpdir(), 'dk-home-'))
      const s = sys()
      const f = writeExisting(home, OLD + 'X-GNOME-Autostart-enabled=false\n')
      expect(autostartState(home, s).enabled).toBe(false)
      setAutostart(home, true)
      expect(existsSync(f)).toBe(false)
      expect(autostartState(home, s).enabled).toBe(true)
    })
    it('ensureAutostart leaves a Hidden=true override untouched', () => {
      const home = mkdtempSync(join(tmpdir(), 'dk-home-'))
      setAutostart(home, false)
      const before = readFileSync(mine(home), 'utf8')
      ensureAutostart(home, '/opt/DeskKnock/deskknock')
      expect(readFileSync(mine(home), 'utf8')).toBe(before)
    })
  })
})
