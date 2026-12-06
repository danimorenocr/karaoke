import { BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

export interface PayMethod { name: string; value: string }
export interface PaymentInfo { whatsapp: string; holder: string; methods: PayMethod[]; qrImage: string | null }

/** Valores por defecto mientras el super admin no haya guardado los suyos. */
const DEFAULTS: PaymentInfo = {
  whatsapp: '573189413881',
  holder: 'Gis*** Dan*** Mor** Cruz ** - Gis** Mor**',
  methods: [{ name: 'Bre-B', value: '@gmc971' }, { name: 'Nequi', value: '3112976229' }],
  qrImage: null,
};

export async function getPaymentInfo(prisma: PrismaService): Promise<PaymentInfo> {
  const row = await prisma.paymentSettings.findUnique({ where: { id: 'main' } }).catch(() => null);
  if (!row) return DEFAULTS;
  const methods = Array.isArray(row.methods) ? (row.methods as unknown as PayMethod[]) : [];
  return { whatsapp: row.whatsapp, holder: row.holder, methods, qrImage: row.qrImage };
}

export async function savePaymentInfo(
  prisma: PrismaService,
  d: { whatsapp?: string; holder?: string; methods?: unknown; qrImage?: string | null },
): Promise<PaymentInfo> {
  const cur = await getPaymentInfo(prisma);
  const data: PaymentInfo = { ...cur };
  if (d.whatsapp !== undefined) {
    const digits = d.whatsapp.replace(/\D/g, '');
    if (digits && (digits.length < 8 || digits.length > 15)) throw new BadRequestException('El WhatsApp debe tener entre 8 y 15 dígitos, con indicativo del país (ej. 573001234567)');
    data.whatsapp = digits;
  }
  if (d.holder !== undefined) data.holder = d.holder.trim().slice(0, 120);
  if (d.methods !== undefined) {
    if (!Array.isArray(d.methods) || d.methods.length > 8) throw new BadRequestException('Máximo 8 medios de pago');
    data.methods = d.methods
      .map((m: any) => ({ name: String(m?.name ?? '').trim().slice(0, 30), value: String(m?.value ?? '').trim().slice(0, 80) }))
      .filter((m) => m.name);
  }
  if (d.qrImage !== undefined) data.qrImage = d.qrImage;
  await prisma.paymentSettings.upsert({
    where: { id: 'main' },
    create: { id: 'main', whatsapp: data.whatsapp, holder: data.holder, methods: data.methods as any, qrImage: data.qrImage },
    update: { whatsapp: data.whatsapp, holder: data.holder, methods: data.methods as any, qrImage: data.qrImage },
  });
  return data;
}
