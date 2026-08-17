'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { apiGet } from '@/lib/useClient';
import { DetailRecord, PortfolioData } from '@/lib/types';
import DetailForm from '@/components/DetailForm';
import Loading from '@/components/Loading';

export default function EditDetailPage() {
  const params = useParams<{ id: string }>();
  const [detail, setDetail] = useState<DetailRecord | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiGet<{ data: PortfolioData }>('/api/data')
      .then((res) => {
        const found = (res.data.importantDetails || []).find((d) => d.id === params.id);
        if (!found) {
          setError('Detail not found');
        } else {
          setDetail(found);
        }
      })
      .catch((err) => setError(err.message));
  }, [params.id]);

  if (error) return <p className="py-10 text-center text-red-600">{error}</p>;
  if (!detail) return <Loading />;

  return (
    <div>
      <h1 className="mb-4 text-lg font-bold">Edit Detail</h1>
      <DetailForm mode="edit" initial={detail} />
    </div>
  );
}
