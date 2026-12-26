'use client'

import React, { useEffect, useRef, useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { apiClient } from '@/lib/api-client'
import {
  focusRing,
  inputClass,
  labelClass
} from '../../setlist/_components/chrome'

const PLATFORMS = [
  ['tiktok', 'TikTok'],
  ['instagram', 'IG Reels'],
  ['youtube', 'YouTube'],
  ['facebook', 'Facebook'],
  ['x', 'X'],
  ['other', 'อื่น ๆ']
] as const

type Failure = { response?: { status: number; data?: { error?: string } } }

/** The gateway words its own refusals in Thai; anything else gets a general line. */
const errorText = (error: unknown) => {
  const res = (error as Failure).response
  if (res && [400, 409, 429].includes(res.status) && res.data?.error)
    return res.data.error
  if (res?.status === 422) return 'ข้อมูลบางช่องไม่ถูกต้อง ลองเช็คอีเมล เบอร์โทร และลิงก์คลิป'
  return 'ส่งไม่สำเร็จ ข้อมูลที่กรอกยังอยู่ ลองกดส่งอีกครั้ง'
}

const buttonClass = `min-h-12 w-full rounded-full bg-likq-ink px-7 font-bold text-white transition-colors duration-300 hover:bg-likq-navy-deep disabled:cursor-not-allowed disabled:opacity-60 ${focusRing}`

export function CreatorForm() {
  const formRef = useRef<HTMLFormElement>(null)
  const doneRef = useRef<HTMLDivElement>(null)
  const [round, setRound] = useState<string | null>(null)

  const send = useMutation({
    mutationFn: async (form: FormData) => {
      const body = { ...Object.fromEntries(form), accept_rules: true }
      const res = await apiClient.post<{ data: { round_label: string } }>(
        '/creator-clips',
        body
      )
      return res.data.data.round_label
    },
    onSuccess: setRound
  })

  useEffect(() => {
    if (round) doneRef.current?.focus()
  }, [round])

  // Keep the person's details, clear only what belongs to the clip just sent.
  const another = () => {
    for (const name of ['clip_url', 'description']) {
      const field = formRef.current?.elements.namedItem(name)
      if (field) (field as HTMLInputElement).value = ''
    }
    setRound(null)
  }

  return (
    <>
      {round && (
        <div
          ref={doneRef}
          tabIndex={-1}
          role="status"
          className="mt-6 rounded-[20px] bg-likq-lavender-pale p-6 focus:outline-none"
        >
          <h3 className="text-xl font-bold text-likq-ink">ได้รับคลิปแล้ว</h3>
          <p className="mt-2 leading-relaxed">
            นับอยู่ในรอบ{round} ถ้าได้รับเลือก ทีมงานจะติดต่อกลับทางโทรศัพท์หรืออีเมล
          </p>
          <button type="button" onClick={another} className={`mt-5 ${buttonClass}`}>
            ส่งอีกคลิป
          </button>
        </div>
      )}

      <form
        ref={formRef}
        hidden={!!round}
        onSubmit={e => {
          e.preventDefault()
          send.mutate(new FormData(e.currentTarget))
        }}
        className="mt-6 space-y-6"
      >
        <Field label="ชื่อเล่น หรือชื่อที่ใช้ในโซเชียล *" name="nickname" required maxLength={100} autoComplete="nickname" />
        <Field label="เบอร์โทร *" name="phone" type="tel" required minLength={9} maxLength={32} autoComplete="tel" hint="ใช้ติดต่อเรื่องรับเงินเมื่อได้รับเลือก" />
        <Field label="อีเมล *" name="email" type="email" required maxLength={256} autoComplete="email" hint="ใช้แจ้งเมื่อได้รับเลือก" />
        <Field label="ชื่อใน OpenChat หรือ LINE ID" name="chat_name" maxLength={100} />

        <fieldset>
          <legend className={labelClass}>แพลตฟอร์ม *</legend>
          <div className="flex flex-wrap gap-2">
            {PLATFORMS.map(([value, label]) => (
              <label key={value} className="relative cursor-pointer">
                <input
                  type="radio"
                  name="platform"
                  value={value}
                  required
                  className="peer absolute inset-0 h-full w-full cursor-pointer opacity-0"
                />
                <span className="flex min-h-11 items-center rounded-full bg-white px-4 ring-1 ring-inset ring-likq-ink/25 transition-colors duration-300 peer-checked:bg-likq-ink peer-checked:font-bold peer-checked:text-white peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-likq-ink">
                  {label}
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <Field label="ลิงก์คลิป *" name="clip_url" type="url" required maxLength={1000} placeholder="https://" hint="ต้องเปิด public และไม่ใช่สตอรี่" />

        <div>
          <label htmlFor="description" className={labelClass}>
            เล่าสั้น ๆ เกี่ยวกับคลิป
          </label>
          <textarea id="description" name="description" rows={3} maxLength={1000} className={inputClass} />
        </div>

        <label className="flex cursor-pointer items-start gap-3 leading-relaxed">
          <input type="checkbox" required className="mt-1 h-5 w-5 shrink-0 accent-likq-ink" />
          <span>
            ยอมรับกติกา และยินยอมให้ LIKQ MUSIC เก็บข้อมูลนี้ไว้ใช้คัดเลือกคลิปและติดต่อเรื่องเงินสนับสนุน *
          </span>
        </label>

        {send.isError && (
          <p role="alert" className="rounded-[14px] bg-red-50 px-4 py-3 text-red-800 ring-1 ring-inset ring-red-300">
            {errorText(send.error)}
          </p>
        )}

        <button type="submit" disabled={send.isPending} className={buttonClass}>
          {send.isPending ? 'กำลังส่ง...' : 'ส่งคลิป'}
        </button>
      </form>
    </>
  )
}

function Field({
  label,
  hint,
  name,
  ...props
}: { label: string; hint?: string; name: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div>
      <label htmlFor={name} className={labelClass}>
        {label}
      </label>
      <input
        id={name}
        name={name}
        aria-describedby={hint && `${name}-hint`}
        className={`${inputClass} min-h-12`}
        {...props}
      />
      {hint && (
        <p id={`${name}-hint`} className="mt-1.5 text-sm">
          {hint}
        </p>
      )}
    </div>
  )
}
