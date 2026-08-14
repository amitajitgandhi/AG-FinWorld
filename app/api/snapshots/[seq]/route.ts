import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/requireAuth';
import { readData, writeData } from '@/lib/github';
import { deleteSnapshot, computeInsights } from '@/lib/portfolio';

export async function DELETE(_req: NextRequest, { params }: { params: { seq: string } }) {
  const unauthorized = await requireAuth();
  if (unauthorized) return unauthorized;

  const seq = Number(params.seq);
  if (!Number.isFinite(seq)) {
    return NextResponse.json({ error: 'Invalid snapshot sequence number' }, { status: 400 });
  }

  const data = await readData();
  const updated = deleteSnapshot(data, seq);
  await writeData(updated);
  return NextResponse.json({ data: updated, insights: computeInsights(updated) });
}
