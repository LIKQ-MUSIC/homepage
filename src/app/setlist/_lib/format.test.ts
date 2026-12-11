import { previewKind } from './format'

const kind = (filename: string, content_type = '') =>
  previewKind({ filename, content_type })

test('a file previews by its extension, then by its stored type', () => {
  expect(kind('song.WAV')).toBe('audio')
  expect(kind('drop.mov', 'application/octet-stream')).toBe('video')
  expect(kind('poster', 'image/png')).toBe('image')
})

test('a file the page cannot show is download only', () => {
  expect(kind('set.zip', 'application/octet-stream')).toBeNull()
  expect(kind('no-extension')).toBeNull()
})
