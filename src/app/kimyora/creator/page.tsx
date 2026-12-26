import type { Metadata } from 'next'
import { lineSeed } from '@/fonts/lineSeed'
import { nunito } from '@/utils/font'
import { HeaderLane } from '../../setlist/_components/chrome'
import { CreatorForm } from './CreatorForm'

const title = 'KIMYORA Creator Support'
const description =
  'ทำคอนเทนต์เกี่ยวกับ KIMYORA แล้วส่งคลิปมา คลิปที่ได้รับเลือกได้เงินสนับสนุน 500 บาท เดือนละ 4 คลิป จาก 4 คน'

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: '/kimyora/creator' },
  openGraph: {
    title,
    description,
    url: '/kimyora/creator',
    siteName: 'LiKQ MUSIC',
    locale: 'th_TH',
    type: 'website',
    images: [{ url: '/logo.png', width: 820, height: 258, alt: 'LIKQ MUSIC' }]
  }
}

const RULES = [
  'คอนเทนต์เกี่ยวกับ KIMYORA ไม่จำกัดรูปแบบ เต้น ร้อง รีแอค ตัดต่อ ได้หมด',
  'ต้องเป็นโพสต์ถาวรและเปิด public ไม่รับสตอรี่',
  'ส่งกี่คลิปก็ได้ แต่ละเดือนเลือก 4 คลิป จาก 4 คน คนละ 1 คลิป',
  'นับรอบจากเวลาที่ส่งฟอร์ม ไม่ใช่วันที่ลงคลิป ตัดรอบสิ้นเดือน 23:59 น. เวลาไทย',
  'ดูจากคุณภาพคลิปและเอนเกจ และอาจกระจายให้คนที่ยังไม่เคยได้ก่อน',
  'ไม่ใช่การแข่งขัน เป็นเงินสนับสนุน ผลการคัดเลือกถือเป็นที่สิ้นสุด',
  'ต้องเป็นคลิปที่ทำเอง และห้ามลบหลังได้รับเงินอย่างน้อย 90 วัน',
  'อนุญาตให้ KIMYORA แชร์หรือรีโพสต์ได้โดยให้เครดิต',
  'อายุต่ำกว่า 18 ต้องได้รับความยินยอมจากผู้ปกครอง'
]

export default function CreatorPage() {
  return (
    <div
      className={`${lineSeed.variable} ${nunito.variable} min-h-dvh bg-likq-paper font-seed text-likq-obsidian selection:bg-likq-beam6 selection:text-likq-ink`}
    >
      <HeaderLane>
        <h1 className="pt-6 font-nunito text-4xl font-light leading-tight md:text-5xl">
          KIMYORA Creator Support
        </h1>
        <p className="mt-4 max-w-prose text-lg leading-relaxed text-white/90">
          ทำคอนเทนต์เกี่ยวกับ KIMYORA แล้วส่งคลิปมา คลิปที่ได้รับเลือกได้เงินสนับสนุน
        </p>
        <p className="mt-6 text-2xl font-bold">
          500 บาทต่อคลิป
          <span className="block text-base font-normal text-white/90">
            เดือนละ 4 คลิป จาก 4 คน คนละ 1 คลิป
          </span>
        </p>
        <p className="mt-4 text-white/90">
          รอบแรก 1 ถึง 31 มกราคม 2027 ส่งก่อนได้ นับเป็นรอบมกราคม
        </p>
        <a
          href="#form"
          className="mt-6 inline-flex min-h-12 items-center rounded-full bg-white px-7 font-bold text-likq-ink transition-colors duration-300 hover:bg-likq-lavender-pale focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        >
          ส่งคลิป
        </a>
      </HeaderLane>

      <main className="mx-auto w-full max-w-2xl px-5 pb-20 md:px-8">
        <section aria-labelledby="rules" className="py-10">
          <h2 id="rules" className="text-2xl font-bold text-likq-ink">
            กติกา
          </h2>
          <ol className="mt-5 list-decimal space-y-3 pl-6 leading-relaxed marker:font-bold marker:text-likq-ink">
            {RULES.map(rule => (
              <li key={rule} className="pl-1">
                {rule}
              </li>
            ))}
          </ol>
        </section>

        <section id="form" aria-labelledby="form-title" className="scroll-mt-6">
          <h2 id="form-title" className="text-2xl font-bold text-likq-ink">
            ส่งคลิป
          </h2>
          <p className="mt-2">ส่งครั้งละ 1 คลิป ช่องที่มี * ต้องกรอก</p>
          <CreatorForm />
        </section>
      </main>
    </div>
  )
}
