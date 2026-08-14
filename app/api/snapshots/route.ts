import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/requireAuth';
import { readData, writeData } from '@/lib/github';
import { takeSnapshot, computeInsights } from '@/lib/portfolio';

export async function POST() {
  const unauthorized = await requireAuth();
  if (unauthorized) return unauthorized;

  const data = await readData();
  const updated = takeSnapshot(data);
  await writeData(updated);
  return NextResponse.json({ data: updated, insights: computeInsights(updated) }, { status: 201 });
}
