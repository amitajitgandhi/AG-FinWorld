import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/requireAuth';
import { getPortfolio, computeInsights } from '@/lib/portfolio';

export async function GET() {
  const unauthorized = await requireAuth();
  if (unauthorized) return unauthorized;

  const data = await getPortfolio();
  const insights = computeInsights(data);
  return NextResponse.json({ data, insights });
}
