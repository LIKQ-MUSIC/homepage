import { bandFromPath } from './folders'

const bands = [
  { id: '30d', name: '30Days2Goodbye Project' },
  { id: 'stang', name: 'Stang Kanlaya' },
  { id: '2nd', name: '2nd Dimension' },
  { id: 'nykw', name: 'NYKW' },
  { id: 'neko', name: 'NekoWink' },
  { id: 'kim', name: 'KIMYORA' },
  { id: '101', name: '101KG' }
]

describe('bandFromPath', () => {
  it('reads the folder the file sits in', () => {
    expect(bandFromPath('KIMYORA/DSC_0001.jpg', bands)).toBe('kim')
    expect(bandFromPath('Xmas 2026/03 NYKW/DSC_0001.jpg', bands)).toBe('nykw')
    expect(bandFromPath('2ndDimension/a.jpg', bands)).toBe('2nd')
    expect(bandFromPath('101kg/a.jpg', bands)).toBe('101')
  })

  it('takes a short form when it names one band only', () => {
    expect(bandFromPath('Stang/a.jpg', bands)).toBe('stang')
    expect(bandFromPath('30Days/a.jpg', bands)).toBe('30d')
    expect(bandFromPath('neko/a.jpg', bands)).toBe('neko')
  })

  it('looks past sub-folders like RAW to the band above', () => {
    expect(bandFromPath('Xmas/KIMYORA/RAW/a.jpg', bands)).toBe('kim')
  })

  it('leaves the file to its capture time when no folder names a band', () => {
    expect(bandFromPath('a.jpg', bands)).toBeNull()
    expect(bandFromPath('Xmas 2026/a.jpg', bands)).toBeNull()
    expect(bandFromPath('Ne/a.jpg', bands)).toBeNull()
  })
})
