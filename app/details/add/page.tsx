import DetailForm from '@/components/DetailForm';

export default function AddDetailPage() {
  return (
    <div>
      <h1 className="mb-4 text-lg font-bold">Add Detail</h1>
      <DetailForm mode="add" />
    </div>
  );
}
