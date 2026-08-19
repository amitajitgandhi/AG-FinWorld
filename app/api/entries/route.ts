import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/requireAuth';
import { addEntry } from '@/lib/portfolio';
import { computeInsights } from '@/lib/portfolio';
import { MEMBERS, ASSET_CATEGORIES, LIABILITY_CATEGORIES } from '@/lib/types';

export async function POST(req: NextRequest) {
  const unauthorized = await requireAuth();
  if (unauthorized) return unauthorized;

  const body = await req.json().catch(() => null);
  if (!body) {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const {
    member,
    type,
    category,
    name,
    institution,
    currentValue,
    investedValue,
    interestRate,
    maturityDate,
    maturityAmount,
    investedDate,
    notes,
    weightGrams,
  } = body;

  if (!MEMBERS.includes(member)) {
    return NextResponse.json({ error: 'Invalid member' }, { status: 400 });
  }
  if (type !== 'asset' && type !== 'liability') {
    return NextResponse.json({ error: 'Invalid type' }, { status: 400 });
  }
  const validCategories = type === 'asset' ? ASSET_CATEGORIES : LIABILITY_CATEGORIES;
  if (!validCategories.includes(category)) {
    return NextResponse.json({ error: 'Invalid category' }, { status: 400 });
  }
  if (!name || typeof name !== 'string') {
    return NextResponse.json({ error: 'Name is required' }, { status: 400 });
  }
  // Gold entries with a weight get currentValue computed automatically
  // (weight * global gold price) inside addEntry, so it's fine if the
  // client didn't send a usable one yet — everything else still requires it.
  const isWeightedGold = category === 'Gold' && typeof weightGrams === 'number';
  if (!isWeightedGold && (typeof currentValue !== 'number' || Number.isNaN(currentValue))) {
    return NextResponse.json({ error: 'currentValue must be a number' }, { status: 400 });
  }

  const data = await addEntry({
    member,
    type,
    category,
    name,
    institution: institution || undefined,
    currentValue: typeof currentValue === 'number' ? currentValue : 0,
    investedValue: typeof investedValue === 'number' ? investedValue : undefined,
    interestRate: typeof interestRate === 'number' ? interestRate : undefined,
    maturityDate: maturityDate || undefined,
    maturityAmount: typeof maturityAmount === 'number' ? maturityAmount : undefined,
    investedDate: investedDate || undefined,
    notes: notes || undefined,
    weightGrams: typeof weightGrams === 'number' ? weightGrams : undefined,
    status: 'active',
  });

  return NextResponse.json({ data, insights: computeInsights(data) }, { status: 201 });
}
