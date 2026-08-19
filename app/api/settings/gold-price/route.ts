import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/requireAuth';
import { updateGoldPrice, computeInsights } from '@/lib/portfolio';

export async function POST(req: NextRequest) {
  const unauthorized = await requireAuth();
  if (unauthorized) return unauthorized;

  const body = await req.json().catch(() => null);
  const price = body?.pricePerGram;
  if (typeof price !== 'number' || Number.isNaN(price) || price <= 0) {
    return NextResponse.json({ error: 'pricePerGram must be a positive number' }, { status: 400 });
  }

  const data = await updateGoldPrice(price);
  return NextResponse.json({ data, insights: computeInsights(data) });
}
