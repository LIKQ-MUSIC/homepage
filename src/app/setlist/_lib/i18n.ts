'use client'

import { useSyncExternalStore } from 'react'

export type Lang = 'th' | 'en'

const th = {
  langName: 'ภาษา',
  notFound: 'ไม่พบลิงก์นี้',
  notFoundHint: 'ลิงก์อาจพิมพ์ผิดหรือถูกยกเลิกแล้ว ขอลิงก์ใหม่จากผู้จัดงาน',
  loadError: 'โหลดข้อมูลไม่สำเร็จ',
  retry: 'ลองอีกครั้ง',
  status: {
    empty: 'ยังไม่เริ่ม',
    draft: 'กำลังกรอก',
    complete: 'เสร็จแล้ว',
    changed: 'แก้หลังส่ง'
  },
  stageAt: (time: string) => `ขึ้นเล่น ${time} น.`,
  minutes: (n: number) => `${n} นาที`,
  songsCount: (n: number) => `${n} เพลง`,

  pickTitle: 'เลือกวงของคุณ',
  pickHint: 'กรอก setlist ทีละเพลง ระบบบันทึกให้อัตโนมัติ กลับมาแก้ได้ตลอด',
  doneCount: (a: number, b: number) => `เสร็จแล้ว ${a} จาก ${b} วง`,
  missingBand: 'ไม่เจอชื่อวงของคุณ? ทักผู้จัดงานในกลุ่ม',
  emptyEvent: 'ผู้จัดยังไม่ได้ใส่รายชื่อวง',

  allBands: 'วงทั้งหมด',
  meterOf: (total: string, slot: string) => `รวม ${total} จาก ${slot}`,
  meterTotal: (total: string) => `รวม ${total}`,
  left: (x: string) => `เหลือ ${x}`,
  over: (x: string) => `เกิน ${x}`,
  meterLabel: 'ความยาวเพลงรวมเทียบกับเวลาโชว์',

  bandInfo: 'ข้อมูลวงและ MC',
  contactName: 'ชื่อผู้ติดต่อ',
  contactPhone: 'เบอร์โทร',
  mcIntro: 'อยากให้ MC แนะนำวงว่าอะไร',
  mcHint: 'สไตล์เพลง เพลงเด่น หรือเรื่องที่อยากให้คนดูรู้',
  bandScreen: 'ไฟล์ขึ้นจอหลักของวง',
  bandScreenHint: 'ใช้กับทุกเพลงที่ไม่ได้ใส่ไฟล์จอของตัวเอง',
  bandInfoMissing: 'ยังไม่มีคำแนะนำให้ MC',

  songN: (n: number) => `เพลงที่ ${n}`,
  title: 'ชื่อเพลง',
  duration: 'ความยาว',
  durationBad: 'ใส่เป็น นาที.วินาที เช่น 3.40',
  mode: 'เพลงนี้',
  bt: 'ใช้ BT',
  live: 'เล่นสด',
  btFile: 'ไฟล์ BT',
  screenFile: 'ไฟล์ขึ้นจอ',
  useBandScreen: 'ใช้ไฟล์หลักของวง',
  noScreen: 'ยังไม่มีไฟล์ขึ้นจอ',
  ownScreen: 'ใช้ไฟล์เฉพาะเพลงนี้แทน',
  backToBand: 'กลับไปใช้ไฟล์หลักของวง',
  note: 'โน้ตถึง production',
  notePh: 'เช่น นับ 4 ก่อนเข้าเพลง ขอไฟโทนเย็น',
  moveUp: 'เลื่อนขึ้น',
  moveDown: 'เลื่อนลง',
  remove: 'ลบเพลงนี้',
  removeConfirm: 'แตะอีกครั้งเพื่อลบ',
  addSong: 'เพิ่มเพลง',
  firstSong: 'เพิ่มเพลงแรกของโชว์',
  ready: 'ครบ',
  incomplete: 'ยังไม่ครบ',
  untitled: 'ยังไม่ใส่ชื่อเพลง',
  metaLive: 'เล่นสด',
  metaBt: 'BT',
  metaNoBt: 'ยังไม่มีไฟล์ BT',
  metaScreenBand: 'จอ: ไฟล์หลัก',
  metaScreenOwn: 'จอ: ไฟล์เฉพาะ',
  editing: 'กำลังแก้ไข',

  chooseFile: 'เลือกไฟล์',
  noFile: 'ยังไม่มีไฟล์',
  replaceFile: 'เปลี่ยนไฟล์',
  removeFile: 'เอาออก',
  uploading: (p: number) => `กำลังอัป ${p}%`,
  uploaded: 'อัปแล้ว',
  uploadFail: 'อัปไม่สำเร็จ ลองเลือกไฟล์ใหม่อีกครั้ง',
  tooBig: 'ไฟล์ใหญ่เกิน 2 GB',
  badType: 'รองรับเฉพาะไฟล์เสียง วิดีโอ หรือรูปภาพ',
  cancel: 'ยกเลิก',

  saving: 'กำลังบันทึก',
  saved: (t: string) => `บันทึกแล้ว ${t}`,
  savedShort: 'บันทึกแล้ว',
  saveFail: 'บันทึกไม่สำเร็จ กำลังลองใหม่',
  notSent: 'ยังไม่ได้ส่ง',
  submit: 'เสร็จแล้ว ส่งให้ production',
  resubmit: 'ส่งอีกครั้ง',
  sentAt: (t: string) => `ส่งแล้ว ${t}`,
  changedHint: 'มีการแก้หลังส่ง',
  missingSongs: (n: number) => `ยังไม่ครบ ${n} เพลง`,
  noSongs: 'ยังไม่มีเพลง',
  waitUploads: 'รอไฟล์อัปให้เสร็จก่อน',
  submitFail: 'ส่งไม่สำเร็จ ลองอีกครั้ง',

  production: 'สำหรับทีม production',
  prodSummary: (done: number, total: number) => `เสร็จแล้ว ${done} จาก ${total} วง`,
  prodChanged: (n: number) => `แก้หลังส่ง ${n} วง`,
  print: 'พิมพ์ run sheet',
  autoRefresh: 'อัปเดตเองทุก 1 นาที',
  colSong: 'เพลง',
  colLength: 'ความยาว',
  colBt: 'BT',
  colScreen: 'ขึ้นจอ',
  colNote: 'โน้ต',
  download: 'โหลด',
  newFile: 'ไฟล์ใหม่',
  contact: 'ผู้ติดต่อ',
  mcLabel: 'MC แนะนำวง',
  nothingYet: 'วงนี้ยังไม่ได้กรอก setlist',
  lastEdit: (t: string) => `แก้ล่าสุด ${t}`,
  totalLength: (total: string) => `ความยาวรวม ${total}`
}

export type Dict = typeof th

const en: Dict = {
  langName: 'Language',
  notFound: 'This link was not found',
  notFoundHint: 'It may be mistyped or retired. Ask the organiser for a new link.',
  loadError: 'Could not load this page',
  retry: 'Try again',
  status: {
    empty: 'Not started',
    draft: 'In progress',
    complete: 'Complete',
    changed: 'Changed after sending'
  },
  stageAt: (time) => `On stage ${time}`,
  minutes: (n) => `${n} min`,
  songsCount: (n) => `${n} ${n === 1 ? 'song' : 'songs'}`,

  pickTitle: 'Pick your band',
  pickHint: 'Fill in your set song by song. It saves as you go, and you can come back any time.',
  doneCount: (a, b) => `${a} of ${b} bands complete`,
  missingBand: 'Band not listed? Message the organiser in the group.',
  emptyEvent: 'The organiser has not added any bands yet.',

  allBands: 'All bands',
  meterOf: (total, slot) => `${total} of ${slot}`,
  meterTotal: (total) => `${total} total`,
  left: (x) => `${x} left`,
  over: (x) => `${x} over`,
  meterLabel: 'Total song length against your set time',

  bandInfo: 'Band and MC',
  contactName: 'Contact name',
  contactPhone: 'Phone',
  mcIntro: 'What should the MC say about you?',
  mcHint: 'Your style, a song to know, anything the crowd should hear',
  bandScreen: 'Main screen file',
  bandScreenHint: 'Plays for every song that has no screen file of its own',
  bandInfoMissing: 'No MC intro yet',

  songN: (n) => `Song ${n}`,
  title: 'Song title',
  duration: 'Length',
  durationBad: 'Use min.sec, e.g. 3.40',
  mode: 'This song',
  bt: 'BT',
  live: 'Live',
  btFile: 'BT file',
  screenFile: 'Screen file',
  useBandScreen: 'Uses the main screen file',
  noScreen: 'No screen file yet',
  ownScreen: 'Use a file just for this song',
  backToBand: 'Go back to the main screen file',
  note: 'Note to production',
  notePh: 'e.g. count-in of 4, cool lighting',
  moveUp: 'Move up',
  moveDown: 'Move down',
  remove: 'Remove song',
  removeConfirm: 'Tap again to remove',
  addSong: 'Add song',
  firstSong: 'Add the first song of your set',
  ready: 'Ready',
  incomplete: 'Incomplete',
  untitled: 'Untitled song',
  metaLive: 'Live',
  metaBt: 'BT',
  metaNoBt: 'No BT file yet',
  metaScreenBand: 'Screen: main',
  metaScreenOwn: 'Screen: own',
  editing: 'Editing',

  chooseFile: 'Choose file',
  noFile: 'No file yet',
  replaceFile: 'Replace',
  removeFile: 'Remove',
  uploading: (p) => `Uploading ${p}%`,
  uploaded: 'Uploaded',
  uploadFail: 'Upload failed. Choose the file again.',
  tooBig: 'File is over 2 GB',
  badType: 'Audio, video or image files only',
  cancel: 'Cancel',

  saving: 'Saving',
  saved: (t) => `Saved ${t}`,
  savedShort: 'Saved',
  saveFail: 'Not saved. Retrying',
  notSent: 'Not sent yet',
  submit: 'Complete, send to production',
  resubmit: 'Send again',
  sentAt: (t) => `Sent ${t}`,
  changedHint: 'Edited after sending',
  missingSongs: (n) => `${n} ${n === 1 ? 'song' : 'songs'} incomplete`,
  noSongs: 'No songs yet',
  waitUploads: 'Wait for uploads to finish',
  submitFail: 'Could not send. Try again.',

  production: 'Production',
  prodSummary: (done, total) => `${done} of ${total} bands complete`,
  prodChanged: (n) => `${n} changed after sending`,
  print: 'Print run sheet',
  autoRefresh: 'Refreshes every minute',
  colSong: 'Song',
  colLength: 'Length',
  colBt: 'BT',
  colScreen: 'Screen',
  colNote: 'Note',
  download: 'Download',
  newFile: 'New file',
  contact: 'Contact',
  mcLabel: 'MC intro',
  nothingYet: 'This band has not filled in a setlist yet',
  lastEdit: (t) => `Last edit ${t}`,
  totalLength: (total) => `Total ${total}`
}

const dicts: Record<Lang, Dict> = { th, en }
const KEY = 'likq-setlist-lang'
const listeners = new Set<() => void>()

function read(): Lang {
  return localStorage.getItem(KEY) === 'en' ? 'en' : 'th'
}

export function setLang(lang: Lang) {
  localStorage.setItem(KEY, lang)
  document.documentElement.lang = lang
  listeners.forEach((fn) => fn())
}

function subscribe(fn: () => void) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

export function useLang() {
  const lang = useSyncExternalStore<Lang>(subscribe, read, () => 'th')
  return { lang, t: dicts[lang] }
}
