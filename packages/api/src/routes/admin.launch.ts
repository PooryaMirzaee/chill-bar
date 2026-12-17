import type { FastifyInstance } from 'fastify'
import { isPaymentReady, loadPaymentSettings } from '../lib/payments/settings.js'
import { isSmsReady, loadSmsSettings } from '../lib/sms/settings.js'
import { isAiReady, loadAiSettings } from '../lib/ai/settings.js'
import { loadSettings } from '../lib/storeSettings.js'
import { env } from '../env.js'
import { prisma } from '../prisma.js'

export type LaunchCheckStatus = 'ok' | 'warn' | 'fail'

export type LaunchCheck = {
  id: string
  title: string
  status: LaunchCheckStatus
  detail: string
  href?: string
}

export type LaunchReadiness = {
  ready: boolean
  blockers: number
  warnings: number
  checkedAt: string
  checks: LaunchCheck[]
}

export async function adminLaunchRoutes(app: FastifyInstance) {
  app.get(
    '/api/admin/launch-readiness',
    { onRequest: [app.authenticate] },
    async (): Promise<LaunchReadiness> => {
      const [store, payment, sms, ai, availableItems, missingImage, zeroPrice] = await Promise.all([
        loadSettings(),
        loadPaymentSettings(),
        loadSmsSettings(),
        loadAiSettings(),
        prisma.menuItem.count({ where: { isAvailable: true } }),
        prisma.menuItem.count({
          where: { isAvailable: true, OR: [{ imageUrl: null }, { imageUrl: '' }] },
        }),
        prisma.menuItem.count({ where: { isAvailable: true, price: 0 } }),
      ])

      const checks: LaunchCheck[] = []

      const payReady = isPaymentReady(payment)
      if (!payment.enabled || !payReady) {
        checks.push({
          id: 'payment',
          title: 'پرداخت آنلاین زرین‌پال',
          status: 'fail',
          detail: !payment.enabled
            ? 'درگاه خاموش است — برای سفارش آنلاین مشتری باید فعال شود.'
            : 'مرچنت‌کد یا آدرس callback ناقص است.',
          href: '/settings?tab=payments',
        })
      } else if (payment.sandbox) {
        checks.push({
          id: 'payment',
          title: 'پرداخت آنلاین زرین‌پال',
          status: 'fail',
          detail: 'هنوز روی Sandbox است — برای لانچ واقعی باید سندباکس خاموش شود.',
          href: '/settings?tab=payments',
        })
      } else {
        checks.push({
          id: 'payment',
          title: 'پرداخت آنلاین زرین‌پال',
          status: 'ok',
          detail: 'فعال و روی محیط واقعی.',
          href: '/settings?tab=payments',
        })
      }

      if (!isSmsReady(sms)) {
        checks.push({
          id: 'sms',
          title: 'پیامک OTP (SMS.ir)',
          status: 'fail',
          detail: 'برای ورود مشتری با موبایل باید API Key و TemplateId تنظیم و فعال شود.',
          href: '/settings?tab=sms',
        })
      } else {
        checks.push({
          id: 'sms',
          title: 'پیامک OTP (SMS.ir)',
          status: 'ok',
          detail: sms.orderNotifyEnabled
            ? 'فعال — اعلان وضعیت سفارش هم روشن است.'
            : 'فعال — اعلان وضعیت سفارش هنوز خاموش است.',
          href: '/settings?tab=sms',
        })
        if (!sms.orderNotifyEnabled || !sms.orderTemplateId) {
          checks.push({
            id: 'sms-order',
            title: 'پیامک وضعیت سفارش',
            status: 'warn',
            detail: 'OTP فعال است ولی اعلان تغییر وضعیت سفارش کامل نیست.',
            href: '/settings?tab=sms',
          })
        }
      }

      const phone = (store.phone || '').trim()
      checks.push({
        id: 'phone',
        title: 'شماره تماس فروشگاه',
        status: phone ? 'ok' : 'fail',
        detail: phone ? phone : 'در تنظیمات فروشگاه خالی است.',
        href: '/settings?tab=store',
      })

      checks.push({
        id: 'open',
        title: 'فروشگاه باز برای سفارش',
        status: store.isOpen ? 'ok' : 'fail',
        detail: store.isOpen ? 'سفارش‌گیری فعال است.' : 'فروشگاه بسته علامت خورده — سفارش ثبت نمی‌شود.',
        href: '/settings?tab=store',
      })

      const missingPct = availableItems ? Math.round((missingImage / availableItems) * 100) : 0
      checks.push({
        id: 'menu-images',
        title: 'تصاویر منو',
        status: missingImage === 0 ? 'ok' : missingImage > 20 ? 'fail' : 'warn',
        detail:
          missingImage === 0
            ? `${availableItems} آیتم فعال همه عکس دارند.`
            : `${missingImage} از ${availableItems} آیتم فعال بدون عکس (${missingPct}٪).`,
        href: '/menu',
      })

      checks.push({
        id: 'menu-price',
        title: 'قیمت آیتم‌ها',
        status: zeroPrice === 0 ? 'ok' : zeroPrice > 15 ? 'fail' : 'warn',
        detail:
          zeroPrice === 0
            ? 'آیتم فعال با قیمت صفر نیست.'
            : `${zeroPrice} آیتم فعال قیمت صفر دارند (مخفی/تکمیل کنید مگر گزینه‌محور باشند).`,
        href: '/menu',
      })

      if (store.features?.aiWaiter) {
        checks.push({
          id: 'ai',
          title: 'گارسون هوشمند',
          status: isAiReady(ai) ? 'ok' : 'warn',
          detail: isAiReady(ai)
            ? 'فیچر روشن و API Key تنظیم شده.'
            : 'در اپ روشن است ولی کلید AvalAI / تنظیمات AI کامل نیست.',
          href: '/settings?tab=ai',
        })
      }

      const redeem = store.waitLounge?.pointsRedemptionEnabled
      if (store.features?.waitLounge) {
        checks.push({
          id: 'loyalty-redeem',
          title: 'مصرف امتیاز سالن انتظار',
          status: redeem ? 'ok' : 'warn',
          detail: redeem
            ? 'مصرف امتیاز فعال است.'
            : 'بازی‌ها فعال‌اند ولی مصرف امتیاز هنوز خاموش است.',
          href: '/settings?tab=features',
        })
      }

      const jwtWeak =
        !env.jwtSecret ||
        env.jwtSecret === 'change-me-to-a-long-random-secret' ||
        env.jwtSecret === 'change-me-in-production' ||
        env.jwtSecret.length < 24
      checks.push({
        id: 'jwt',
        title: 'امنیت JWT_SECRET',
        status: jwtWeak ? 'fail' : 'ok',
        detail: jwtWeak
          ? 'رمز JWT پیش‌فرض یا کوتاه است — قبل از لانچ عوض کنید.'
          : 'تنظیم شده.',
      })

      checks.push({
        id: 'www',
        title: 'دامنه www',
        status: 'warn',
        detail:
          'اگر www.chill-bar.ir خطای ۵۰۲ می‌دهد، در 1Panel سایت www را به همان پروکسی 8080 وصل کنید یا به دامنه اصلی ریدایرکت کنید.',
        href: undefined,
      })

      const blockers = checks.filter((c) => c.status === 'fail').length
      const warnings = checks.filter((c) => c.status === 'warn').length

      return {
        ready: blockers === 0,
        blockers,
        warnings,
        checkedAt: new Date().toISOString(),
        checks,
      }
    },
  )
}
